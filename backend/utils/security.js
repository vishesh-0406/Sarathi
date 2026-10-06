const crypto = require('crypto');

const OTP_TTL_MS = 15 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_COOLDOWN_MS = 30 * 1000;

// Cryptographically secure 6-digit one-time code
const generateOtp = () => crypto.randomInt(100000, 1000000).toString();

// OTPs are stored hashed so a database leak does not expose live codes
const hashOtp = (otp) => crypto.createHash('sha256').update(String(otp).trim()).digest('hex');

// Constant-time comparison of a submitted OTP against its stored hash
const otpMatches = (otp, storedHash) => {
    if (!otp || !storedHash) return false;
    const a = Buffer.from(hashOtp(otp), 'hex');
    const b = Buffer.from(String(storedHash), 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
};

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const escapeHtml = (value) => String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

// Hide internal error details from API clients outside development
const errorDetail = (err) => (process.env.NODE_ENV === 'production' ? undefined : err?.message);

module.exports = {
    OTP_TTL_MS,
    OTP_MAX_ATTEMPTS,
    OTP_RESEND_COOLDOWN_MS,
    generateOtp,
    hashOtp,
    otpMatches,
    escapeRegex,
    escapeHtml,
    errorDetail
};
