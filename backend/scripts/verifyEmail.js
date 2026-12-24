/**
 * Verifies SMTP transport configuration without printing credentials.
 * Loads backend/.env, prints non-sensitive config status, runs transporter.verify(),
 * and exits cleanly with 0 on success or 1 on failure.
 *
 * Usage: npm run verify:email
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });

const emailService = require('../services/emailService');

async function verifyEmail() {
    const status = emailService.getConfigStatus();
    console.log('[EMAIL VERIFY] Configuration:', {
        transportMode: status.transportMode,
        resolvedFrom: status.resolvedFrom,
        passConfigured: status.passConfigured
    });

    try {
        await emailService.verifyTransport();
        console.log('[EMAIL VERIFY] SMTP transporter verification succeeded.');
        emailService.transporter?.close?.();
        process.exit(0);
    } catch (err) {
        console.error('[EMAIL VERIFY] SMTP transporter verification failed:', err.message);
        emailService.transporter?.close?.();
        process.exit(1);
    }
}

verifyEmail();
