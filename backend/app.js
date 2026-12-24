const express = require('express');
const cors = require('cors');
require('./config/auth'); // fail fast if JWT_SECRET is missing
const companyRoutes = require('./routes/companyRoutes');
const questionRoutes = require('./routes/questionRoutes');
const codeRoutes = require('./routes/codeRoutes');
const authRoutes = require('./routes/authRoutes');
const userProgressRoutes = require('./routes/userProgressRoutes');
const mockTestRoutes = require('./routes/mockTestRoutes');
const pipelineRoutes = require('./routes/pipelineRoutes');
const { getStats } = require('./controllers/trendsController');

const app = express();

const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean);

app.disable('x-powered-by');
app.disable('x-powered-by');
app.set('trust proxy', 1); // Trust the single Caddy reverse-proxy hop so req.ip is the real client IP

app.use(cors({
    origin(origin, callback) {
        // Allow same-origin / non-browser requests (no Origin header) and whitelisted frontends
        if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
        callback(null, false);
    }
}));
app.use(express.json({ limit: '200kb' }));

if (!['production', 'test'].includes(process.env.NODE_ENV)) {
    app.use((req, res, next) => {
        console.log(`[REQ] ${req.method} ${req.path}`);
        next();
    });
}

app.get('/ping', (req, res) => res.send('pong'));
app.get('/api/stats', getStats);

app.use('/api/auth', authRoutes);
app.use('/api/user/mock-test', mockTestRoutes);
app.use('/api/user', userProgressRoutes);
app.use('/api/pipeline', pipelineRoutes);
app.use('/api/companies', companyRoutes);
app.use('/api/questions', questionRoutes);
app.use('/api/code', codeRoutes);

app.use((req, res) => res.status(404).json({ message: 'Route not found' }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
    if (err.type === 'entity.too.large') {
        return res.status(413).json({ message: 'Request body too large' });
    }
    if (err.type === 'entity.parse.failed') {
        return res.status(400).json({ message: 'Malformed JSON body' });
    }
    console.error('Unhandled error:', err);
    res.status(500).json({ message: 'Internal server error' });
});

module.exports = app;
