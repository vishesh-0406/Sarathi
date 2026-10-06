const express = require('express');
const router = express.Router();
const { runCode, runAllCode, submitCode } = require('../controllers/codeController');
const { protect } = require('../middleware/authMiddleware');
const rateLimit = require('../middleware/rateLimit');

// Code execution spawns processes on the host: only signed-in users, and rate limited per account
const executionLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 20,
    keyBy: (req) => String(req.user?._id || req.ip),
    message: 'You are running code too quickly. Please wait a minute.'
});

router.use(protect, executionLimiter);

router.post('/run', runCode);
router.post('/run-all', runAllCode);
router.post('/submit', submitCode);

module.exports = router;
