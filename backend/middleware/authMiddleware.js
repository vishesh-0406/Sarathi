const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { JWT_SECRET } = require('../config/auth');

const readBearerToken = (req) => {
    const header = req.headers.authorization || '';
    return header.startsWith('Bearer ') ? header.slice(7).trim() : null;
};

const protect = async (req, res, next) => {
    const token = readBearerToken(req);
    if (!token) {
        return res.status(401).json({ message: 'Not authorized, no token provided' });
    }

    try {
        // Verify token signature and expiration
        const decoded = jwt.verify(token, JWT_SECRET);

        // Attach user document (excluding password hash) to request
        req.user = await User.findById(decoded.id).select('-password');

        if (!req.user) {
            return res.status(401).json({ message: 'Not authorized, user no longer exists' });
        }
        if (!req.user.isEmailVerified) {
            return res.status(403).json({ message: 'Please verify your email address first' });
        }

        next();
    } catch (error) {
        return res.status(401).json({ message: 'Not authorized, token invalid or expired' });
    }
};

/**
 * Optional protection middleware:
 * Populates req.user if a valid token for a verified user is provided,
 * otherwise continues as guest.
 */
const protectOptional = async (req, res, next) => {
    const token = readBearerToken(req);
    if (token) {
        try {
            const decoded = jwt.verify(token, JWT_SECRET);
            const user = await User.findById(decoded.id).select('-password');
            req.user = user && user.isEmailVerified ? user : null;
        } catch (error) {
            // Silently treat invalid/expired token as guest
            req.user = null;
        }
    }
    next();
};

// Must run after `protect`
const adminOnly = (req, res, next) => {
    if (req.user?.role !== 'admin') {
        return res.status(403).json({ message: 'Admin access required' });
    }
    next();
};

module.exports = { protect, protectOptional, adminOnly };
