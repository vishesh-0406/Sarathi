/**
 * Prepares the database with real data only:
 *  1. upserts the 20 supported companies,
 *  2. removes any question that did not come through the reviewed Reddit pipeline,
 *  3. loads data/pipeline/output/approved_questions.json and approved_topic_reports.json.
 * Safe to re-run: pipeline questions are updated in place, so users' progress stays linked.
 * Usage: npm run seed
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });
const mongoose = require('mongoose');
const Question = require('./models/Question');
const Company = require('./models/Company');
const pipelineSyncService = require('./services/pipelineSyncService');

const COMPANIES = [
    { name: 'TCS', type: 'service' },
    { name: 'Infosys', type: 'service' },
    { name: 'Wipro', type: 'service' },
    { name: 'Accenture', type: 'service' },
    { name: 'Cognizant', type: 'service' },
    { name: 'Capgemini', type: 'service' },
    { name: 'HCLTech', type: 'service' },
    { name: 'Tech Mahindra', type: 'service' },
    { name: 'LTIMindtree', type: 'service' },
    { name: 'Genpact', type: 'service' },
    { name: 'Amazon', type: 'product' },
    { name: 'Google', type: 'product' },
    { name: 'Microsoft', type: 'product' },
    { name: 'Adobe', type: 'product' },
    { name: 'Oracle', type: 'product' },
    { name: 'Salesforce', type: 'product' },
    { name: 'Uber', type: 'product' },
    { name: 'Zoho', type: 'product' },
    { name: 'Flipkart', type: 'product' },
    { name: 'Goldman Sachs', type: 'product' }
];

async function seed() {
    await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/sarathi');
    console.log('Connected to MongoDB.');

    for (const company of COMPANIES) {
        await Company.updateOne({ name: company.name }, { $set: company }, { upsert: true });
    }
    console.log(`Companies ready: ${COMPANIES.length}.`);

    const removed = await Question.deleteMany({ dataOrigin: { $ne: 'pipeline' } });
    if (removed.deletedCount) console.log(`Removed ${removed.deletedCount} non-real (curated) questions.`);

    const { questions, topicReports } = await pipelineSyncService.loadApprovedFeeds();
    if (!questions.feedFound) {
        console.log('No approved questions yet. Run the data pipeline and review step first (see data/pipeline/README.md).');
    } else {
        console.log(`Approved questions: ${questions.totalInserted} new, ${questions.totalReplaced} updated, ${questions.totalFailed} failed.`);
    }
    console.log(`Topic reports: ${topicReports.upserted} loaded, ${topicReports.failed} failed, ${topicReports.pruned} older than 2 years pruned.`);

    const total = await Question.countDocuments();
    console.log(`Database now holds ${total} real questions.`);
    await mongoose.disconnect();
}

seed().catch(err => {
    console.error('Seeding error:', err.message);
    process.exit(1);
});
