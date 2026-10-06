const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { validateEmail } = require('../utils/emailValidator');
const emailService = require('../services/emailService');
const { JWT_SECRET } = require('../config/auth');
const {
    OTP_TTL_MS,
    OTP_MAX_ATTEMPTS,
    OTP_RESEND_COOLDOWN_MS,
    generateOtp,
    hashOtp,
    otpMatches,
    errorDetail
} = require('../utils/security');

// Generate stateless JWT token valid for 7 days
const generateToken = (id) => {
    return jwt.sign({ id }, JWT_SECRET, {
        expiresIn: '7d'
    });
};

// Single public shape for a user profile across every auth response
const toProfile = (user) => ({
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role || 'user',
    targetCompany: user.targetCompany,
    solvedCount: user.solvedQuestions ? user.solvedQuestions.length : 0,
    bookmarksCount: user.bookmarks ? user.bookmarks.length : 0,
    hasCompletedOnboarding: user.hasCompletedOnboarding || false,
    onboardedAt: user.onboardedAt,
    targetPlacementDate: user.targetPlacementDate,
    mockTestReports: user.mockTestReports || [],
    createdAt: user.createdAt
});

const authSuccess = (res, user, message) => res.json({
    success: true,
    message,
    token: generateToken(user._id),
    user: toProfile(user)
});

const normalize = (email) => String(email || '').toLowerCase().trim();

const isCoolingDown = (lastSentAt) =>
    lastSentAt && Date.now() - new Date(lastSentAt).getTime() < OTP_RESEND_COOLDOWN_MS;

// Stores a fresh hashed verification code on the user and returns the raw code for emailing
const issueVerificationOtp = (user) => {
    const otp = generateOtp();
    user.emailVerificationOtp = hashOtp(otp);
    user.otpExpiresAt = new Date(Date.now() + OTP_TTL_MS);
    user.otpAttempts = 0;
    user.otpLastSentAt = new Date();
    return otp;
};

const issueResetOtp = (user) => {
    const otp = generateOtp();
    user.resetPasswordOtp = hashOtp(otp);
    user.resetPasswordExpires = new Date(Date.now() + OTP_TTL_MS);
    user.resetOtpAttempts = 0;
    user.resetOtpLastSentAt = new Date();
    return otp;
};

const EMAIL_FAILED_MESSAGE = 'We could not send the email right now. Please try again in a minute.';

/**
 * @desc    Register a new user with real email validation & 6-digit OTP generation
 * @route   POST /api/auth/register
 * @access  Public
 */
const registerUser = async (req, res) => {
    try {
        const { name, email, password, targetCompany } = req.body;

        // 1. Basic validation checks
        if (!name || !email || !password) {
            return res.status(400).json({ message: 'Please provide all required fields (name, email, password)' });
        }

        if (typeof password !== 'string' || password.length < 8) {
            return res.status(400).json({ message: 'Password must be at least 8 characters long' });
        }

        // 2. Strict Email Verification (syntax, disposable blacklist & live DNS MX lookup)
        const emailCheck = await validateEmail(email);
        if (!emailCheck.isValid) {
            return res.status(400).json({ message: emailCheck.reason });
        }

        const normalizedEmail = emailCheck.normalizedEmail;

        // 3. Check if user already exists
        let user = await User.findOne({ email: normalizedEmail }).select('+otpLastSentAt');
        if (user && user.isEmailVerified) {
            return res.status(400).json({
                message: 'An account with this email is already registered. Please sign in instead.'
            });
        }

        if (user && isCoolingDown(user.otpLastSentAt)) {
            return res.status(429).json({ message: 'A code was sent moments ago. Please wait 30 seconds before trying again.' });
        }

        if (user) {
            // Registration was started earlier but never verified: honour the latest details
            user.name = String(name).trim();
            user.targetCompany = targetCompany ? String(targetCompany).trim() : 'Amazon';
            user.password = password;
        } else {
            user = new User({
                name: String(name).trim(),
                email: normalizedEmail,
                password,
                targetCompany: targetCompany ? String(targetCompany).trim() : 'Amazon',
                isEmailVerified: false
            });
        }

        const otp = issueVerificationOtp(user);
        await user.save();

        const sent = await emailService.sendVerificationEmail(normalizedEmail, otp, user.name);
        if (!sent.success) {
            return res.status(502).json({ message: EMAIL_FAILED_MESSAGE });
        }

        res.status(201).json({
            success: true,
            requiresVerification: true,
            message: `A 6-digit verification code has been sent to ${normalizedEmail}. Please check your inbox to activate your account.`,
            email: normalizedEmail
        });
    } catch (error) {
        console.error('Registration error:', error.message);
        if (error.name === 'ValidationError') {
            return res.status(400).json({ message: Object.values(error.errors)[0]?.message || 'Invalid details' });
        }
        res.status(500).json({ message: 'Registration failed', error: errorDetail(error) });
    }
};

/**
 * @desc    Verify Email with 6-digit OTP
 * @route   POST /api/auth/verify-email
 * @access  Public
 */
const verifyEmail = async (req, res) => {
    try {
        const { email, otp } = req.body;

        if (!email || !otp) {
            return res.status(400).json({ message: 'Please provide both email and 6-digit verification code' });
        }

        const user = await User.findOne({ email: normalize(email) })
            .select('+emailVerificationOtp +otpExpiresAt +otpAttempts');

        // Same response for unknown users and wrong codes, so emails cannot be enumerated
        const invalid = () => res.status(400).json({ message: 'Incorrect or expired verification code.' });

        if (!user) return invalid();

        // Never issue a session for an already-verified account here: that must go through /login
        if (user.isEmailVerified) {
            return res.status(400).json({ message: 'This email is already verified. Please sign in with your password.' });
        }

        if (!user.emailVerificationOtp || !user.otpExpiresAt || new Date() > user.otpExpiresAt) {
            return res.status(400).json({ message: 'Verification code has expired. Please click "Resend Code".' });
        }

        if ((user.otpAttempts || 0) >= OTP_MAX_ATTEMPTS) {
            return res.status(429).json({ message: 'Too many incorrect attempts. Please request a new code.' });
        }

        if (!otpMatches(otp, user.emailVerificationOtp)) {
            user.otpAttempts = (user.otpAttempts || 0) + 1;
            await user.save();
            return invalid();
        }

        // Mark verified & clear OTP
        user.isEmailVerified = true;
        user.emailVerificationOtp = undefined;
        user.otpExpiresAt = undefined;
        user.otpAttempts = 0;
        await user.save();

        authSuccess(res, user, 'Email successfully verified! Welcome to Sarathi.');
    } catch (error) {
        console.error('Verify email error:', error.message);
        res.status(500).json({ message: 'Verification failed', error: errorDetail(error) });
    }
};

/**
 * @desc    Resend 6-digit OTP verification code
 * @route   POST /api/auth/resend-otp
 * @access  Public
 */
const resendOtp = async (req, res) => {
    try {
        const { email } = req.body;
        if (!email) {
            return res.status(400).json({ message: 'Please provide email address' });
        }

        const normalizedEmail = normalize(email);
        const genericReply = () => res.json({
            success: true,
            message: `If ${normalizedEmail} has a pending registration, a fresh code has been sent.`
        });

        const user = await User.findOne({ email: normalizedEmail }).select('+otpLastSentAt');
        if (!user || user.isEmailVerified) return genericReply();

        if (isCoolingDown(user.otpLastSentAt)) {
            return res.status(429).json({ message: 'Please wait 30 seconds before requesting another code.' });
        }

        const otp = issueVerificationOtp(user);
        await user.save();

        const sent = await emailService.sendVerificationEmail(normalizedEmail, otp, user.name || 'Candidate');
        if (!sent.success) {
            return res.status(502).json({ message: EMAIL_FAILED_MESSAGE });
        }

        genericReply();
    } catch (error) {
        console.error('Resend OTP error:', error.message);
        res.status(500).json({ message: 'Failed to resend code', error: errorDetail(error) });
    }
};

/**
 * @desc    Authenticate user & get token (requires verified email)
 * @route   POST /api/auth/login
 * @access  Public
 */
const loginUser = async (req, res) => {
    try {
        const { email, password } = req.body;

        // 1. Validation checks
        if (!email || !password) {
            return res.status(400).json({ message: 'Please provide both email and password' });
        }

        const normalizedEmail = normalize(email);

        // 2. Find user (explicitly include password hash with +password)
        const user = await User.findOne({ email: normalizedEmail }).select('+password +otpLastSentAt');

        // 3. Verify existence and compare bcrypt password hash
        if (!user || !(await user.matchPassword(String(password)))) {
            return res.status(401).json({ message: 'Invalid email or password. Please check your credentials.' });
        }

        // 4. Enforce Email Verification Check
        if (!user.isEmailVerified) {
            // Only send a new code if the previous one was not sent moments ago
            if (!isCoolingDown(user.otpLastSentAt)) {
                const otp = issueVerificationOtp(user);
                await user.save();
                const sent = await emailService.sendVerificationEmail(normalizedEmail, otp, user.name || 'Candidate');
                if (!sent.success) {
                    return res.status(502).json({ message: EMAIL_FAILED_MESSAGE });
                }
            }

            return res.status(403).json({
                requiresVerification: true,
                message: `Your email address is not yet verified. A 6-digit verification code has been sent to ${normalizedEmail}.`,
                email: normalizedEmail
            });
        }

        // 5. Return token and user profile
        authSuccess(res, user, 'Signed in successfully.');
    } catch (error) {
        console.error('Login error:', error.message);
        res.status(500).json({ message: 'Login failed', error: errorDetail(error) });
    }
};

/**
 * @desc    Get current authenticated user profile
 * @route   GET /api/auth/me
 * @access  Private
 */
const getMe = async (req, res) => {
    res.json(toProfile(req.user));
};

/**
 * @desc    Update user profile & target company preference
 * @route   PUT /api/auth/profile
 * @access  Private
 */
const updateProfile = async (req, res) => {
    try {
        const user = await User.findById(req.user._id);
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        if (typeof req.body.name === 'string' && req.body.name.trim()) {
            user.name = req.body.name.trim();
        }

        if (typeof req.body.targetCompany === 'string' && req.body.targetCompany.trim()) {
            user.targetCompany = req.body.targetCompany.trim();
        }

        const updatedUser = await user.save();
        res.json(toProfile(updatedUser));
    } catch (error) {
        console.error('Update profile error:', error.message);
        res.status(500).json({ message: 'Failed to update profile', error: errorDetail(error) });
    }
};

/**
 * @desc    Request Password Reset (Dispatches 6-digit OTP to user's real email)
 * @route   POST /api/auth/forgot-password
 * @access  Public
 */
const forgotPassword = async (req, res) => {
    try {
        const { email } = req.body;
        if (!email) {
            return res.status(400).json({ message: 'Please enter your registered email address' });
        }

        const normalizedEmail = normalize(email);
        const genericReply = () => res.json({
            success: true,
            message: `If an account exists for ${normalizedEmail}, a 6-digit reset code has been sent.`,
            email: normalizedEmail
        });

        const user = await User.findOne({ email: normalizedEmail }).select('+resetOtpLastSentAt');
        if (!user) return genericReply();

        if (isCoolingDown(user.resetOtpLastSentAt)) {
            return res.status(429).json({ message: 'Please wait 30 seconds before requesting another code.' });
        }

        const otp = issueResetOtp(user);
        await user.save();

        const sent = await emailService.sendPasswordResetEmail(normalizedEmail, otp, user.name || 'Candidate');
        if (!sent.success) {
            return res.status(502).json({ message: EMAIL_FAILED_MESSAGE });
        }

        genericReply();
    } catch (error) {
        console.error('Forgot password error:', error.message);
        res.status(500).json({ message: 'Failed to process password reset request', error: errorDetail(error) });
    }
};

/**
 * @desc    Verify OTP and Reset Password
 * @route   POST /api/auth/reset-password
 * @access  Public
 */
const resetPassword = async (req, res) => {
    try {
        const { email, otp, newPassword } = req.body;

        if (!email || !otp || !newPassword) {
            return res.status(400).json({ message: 'Please provide email, verification code, and new password' });
        }

        if (typeof newPassword !== 'string' || newPassword.length < 8) {
            return res.status(400).json({ message: 'New password must be at least 8 characters long' });
        }

        const user = await User.findOne({ email: normalize(email) })
            .select('+password +resetPasswordOtp +resetPasswordExpires +resetOtpAttempts');

        const invalid = () => res.status(400).json({ message: 'Incorrect or expired reset code.' });

        if (!user || !user.resetPasswordOtp || !user.resetPasswordExpires) return invalid();

        if (new Date() > user.resetPasswordExpires) {
            return res.status(400).json({ message: 'Reset code has expired. Please request a new code.' });
        }

        if ((user.resetOtpAttempts || 0) >= OTP_MAX_ATTEMPTS) {
            return res.status(429).json({ message: 'Too many incorrect attempts. Please request a new code.' });
        }

        if (!otpMatches(otp, user.resetPasswordOtp)) {
            user.resetOtpAttempts = (user.resetOtpAttempts || 0) + 1;
            await user.save();
            return invalid();
        }

        // Update password and clear OTP
        user.password = newPassword; // Will be hashed by pre-save hook
        user.resetPasswordOtp = undefined;
        user.resetPasswordExpires = undefined;
        user.resetOtpAttempts = 0;
        user.isEmailVerified = true; // Proves ownership of email
        await user.save();

        authSuccess(res, user, 'Password reset successful! You are now signed in.');
    } catch (error) {
        console.error('Reset password error:', error.message);
        res.status(500).json({ message: 'Failed to reset password', error: errorDetail(error) });
    }
};

module.exports = {
    registerUser,
    verifyEmail,
    resendOtp,
    loginUser,
    getMe,
    updateProfile,
    forgotPassword,
    resetPassword
};
