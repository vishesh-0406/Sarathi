const express = require('express');
const router = express.Router();
const {
    registerUser,
    verifyEmail,
    resendOtp,
    loginUser,
    getMe,
    updateProfile,
    forgotPassword,
    resetPassword
} = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');
const rateLimit = require('../middleware/rateLimit');

const FIFTEEN_MIN = 15 * 60 * 1000;

// Brute-force protection on credential and OTP endpoints (per IP)
const credentialLimiter = rateLimit({ windowMs: FIFTEEN_MIN, max: 20, message: 'Too many sign-in attempts. Please try again in 15 minutes.' });
const otpLimiter = rateLimit({ windowMs: FIFTEEN_MIN, max: 15, message: 'Too many verification attempts. Please try again in 15 minutes.' });
const emailLimiter = rateLimit({ windowMs: FIFTEEN_MIN, max: 8, message: 'Too many emails requested. Please try again in 15 minutes.' });

router.post('/register', emailLimiter, registerUser);
router.post('/verify-email', otpLimiter, verifyEmail);
router.post('/resend-otp', emailLimiter, resendOtp);
router.post('/login', credentialLimiter, loginUser);
router.post('/forgot-password', emailLimiter, forgotPassword);
router.post('/reset-password', otpLimiter, resetPassword);
router.get('/me', protect, getMe);
router.put('/profile', protect, updateProfile);

module.exports = router;
