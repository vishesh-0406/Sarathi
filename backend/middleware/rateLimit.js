/**
 * Minimal in-memory fixed-window rate limiter.
 * Good enough for a single-process deployment; swap for a Redis-backed
 * limiter if the API is ever scaled horizontally.
 */
const rateLimit = ({ windowMs, max, message, keyBy = (req) => req.ip }) => {
    const hits = new Map();

    setInterval(() => {
        const now = Date.now();
        for (const [key, entry] of hits) {
            if (entry.resetAt <= now) hits.delete(key);
        }
    }, windowMs).unref();

    return (req, res, next) => {
        const key = keyBy(req);
        const now = Date.now();
        let entry = hits.get(key);

        if (!entry || entry.resetAt <= now) {
            entry = { count: 0, resetAt: now + windowMs };
            hits.set(key, entry);
        }

        entry.count += 1;
        if (entry.count > max) {
            res.set('Retry-After', Math.ceil((entry.resetAt - now) / 1000));
            return res.status(429).json({ message: message || 'Too many requests. Please try again later.' });
        }
        next();
    };
};

module.exports = rateLimit;
