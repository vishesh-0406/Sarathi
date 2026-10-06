require('dotenv').config({ quiet: true });
const connectDb = require('./config/db');
const app = require('./app');
const pipelineSyncService = require('./services/pipelineSyncService');

const PORT = Number(process.env.PORT) || 5000;
const HOST = process.env.HOST || '127.0.0.1';

const startServer = async () => {
    try {
        await connectDb();
        app.listen(PORT, HOST, () => {
            console.log(`Sarathi server running on http://${HOST}:${PORT}`);
            if (process.env.PIPELINE_WORKER !== 'off') {
                pipelineSyncService.startAutomatedWorker({ intervalHours: 24, runOnStart: false });
            }
        });
    } catch (err) {
        console.error('Failed to start server:', err);
        process.exit(1);
    }
};

startServer();
