/**
 * Prepares the database with real data only for the 9 target companies:
 *  1. removes any Company, Question, or TopicReport outside the 9 target companies,
 *  2. upserts the 9 supported target companies,
 *  3. removes any question that did not come through the reviewed pipeline,
 *  4. loads data/pipeline/output/approved_questions.json and approved_topic_reports.json,
 *  5. verifies no out-of-scope company documents remain after upserting.
 * Safe to re-run: pipeline questions are updated in place, so users' progress stays linked.
 * Usage: npm run seed
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });
const mongoose = require('mongoose');
const Question = require('./models/Question');
const Company = require('./models/Company');
const TopicReport = require('./models/TopicReport');
const pipelineSyncService = require('./services/pipelineSyncService');

const COMPANIES = [
    { name: 'TCS', type: 'service' },
    { name: 'Infosys', type: 'service' },
    { name: 'Cognizant', type: 'service' },
    { name: 'LTIMindtree', type: 'service' },
    { name: 'Capgemini', type: 'service' },
    { name: 'Amazon', type: 'product' },
    { name: 'Google', type: 'product' },
    { name: 'Microsoft', type: 'product' },
    { name: 'Uber', type: 'product' }
];

const TARGET_COMPANY_NAMES = COMPANIES.map(c => c.name);

async function seed() {
    await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/sarathi');
    console.log('Connected to MongoDB.');

    const prePrune = await pipelineSyncService.pruneNonTargetCompanies();
    const preTotal = prePrune.companiesDeleted + prePrune.questionsDeleted + prePrune.topicReportsDeleted;
    if (preTotal > 0) {
        console.log(`Pruned non-target companies before seed: ${prePrune.companiesDeleted} companies, ${prePrune.questionsDeleted} questions, ${prePrune.topicReportsDeleted} topic reports.`);
    }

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

    const postPrune = await Promise.all([
        Company.deleteMany({ name: { $nin: TARGET_COMPANY_NAMES } }),
        Question.deleteMany({ company: { $nin: TARGET_COMPANY_NAMES } }),
        TopicReport.deleteMany({ company: { $nin: TARGET_COMPANY_NAMES } })
    ]);
    const postDeleted = postPrune.reduce((sum, r) => sum + (r.deletedCount || 0), 0);
    if (postDeleted > 0) {
        console.log(`Post-seed cleanup removed ${postDeleted} out-of-scope document(s).`);
    }

    const total = await Question.countDocuments();
    console.log(`Database now holds ${total} real questions.`);
    await mongoose.disconnect();
}

seed().catch(err => {
    console.error('Seeding error:', err.message);
    process.exit(1);
});
