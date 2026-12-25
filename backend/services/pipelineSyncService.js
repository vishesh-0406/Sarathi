const fs = require('fs');
const path = require('path');
const Question = require('../models/Question');
const TopicReport = require('../models/TopicReport');
const Company = require('../models/Company');
const COMPANY_ROUNDS_CONFIG = require('../config/companyRoundsConfig');
const { escapeRegex } = require('../utils/security');

const TARGET_COMPANIES = Object.keys(COMPANY_ROUNDS_CONFIG);
const TARGET_COMPANY_SET = new Set(TARGET_COMPANIES.map(c => c.toLowerCase()));
const isTargetCompany = (company) => TARGET_COMPANY_SET.has(String(company || '').trim().toLowerCase());

// Reviewed output of the ETL pipeline (data/pipeline). Only these files are ever ingested.
const APPROVED_FEED_PATH = path.join(__dirname, '../../data/pipeline/output/approved_questions.json');
const APPROVED_TOPICS_PATH = path.join(__dirname, '../../data/pipeline/output/approved_topic_reports.json');

const readFeed = (file) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null);

/**
 * Sarathi Dynamic Placement Intelligence Data Pipeline
 * 
 * Rules:
 * 1. 2-Year Rolling Retention Window:
 *    Keeps authentic hiring cycle questions within [currentYear - 2, currentYear] (e.g. 2024–2026).
 *    Any question older than 2 years is automatically pruned.
 * 
 * 2. Company-Scoped Replacement & Deduplication:
 *    If a new hiring cycle question arrives for Company X (e.g., Amazon) and already exists in Company X,
 *    the old question in Company X is removed and replaced with the updated hiring cycle version.
 *    Any other company (e.g., TCS, Infosys) containing that same problem pattern is STRICTLY UNTOUCHED.
 */

class PipelineSyncService {
    constructor() {
        this.schedulerInterval = null;
        this.lastRunAt = null;
        this.nextRunAt = null;
        this.isRunning = false;
        this.intervalHours = 24;
    }

    get currentYear() {
        return new Date().getFullYear();
    }

    /**
     * Enforce 2-year rolling retention for a company or all companies
     * @param {string|null} company - Optional specific company name
     * @param {number} currentYear - Reference hiring year
     */
    async enforceRollingRetention(company = null, currentYear = this.currentYear) {
        // Only automatically ingested questions expire; curated questions are managed by hand
        const minYear = currentYear - 2; // e.g. 2026 - 2 = 2024
        const filter = {
            year: { $lt: minYear },
            dataOrigin: 'pipeline'
        };

        if (company) {
            filter.company = company;
        }

        const deleteResult = await Question.deleteMany(filter);
        return {
            minRetainedYear: minYear,
            currentYear,
            company: company || 'ALL_COMPANIES',
            prunedCount: deleteResult.deletedCount
        };
    }

    /**
     * Ingest or update a single question for a specific enterprise with company isolation
     * @param {string} company - Target enterprise (e.g. 'Amazon')
     * @param {Object} questionData - New question details
     * @param {number} cycleYear - Current hiring cycle year
     */
    async ingestCompanyQuestion(company, questionData, cycleYear = this.currentYear) {
        if (!company || !questionData) {
            throw new Error('Company and question data are required for pipeline ingestion');
        }

        const normalizedTitle = String(questionData.title || '').trim();
        const problemStatement = String(questionData.problemStatement || questionData.selftext || '').trim();
        if (!normalizedTitle || !problemStatement) {
            throw new Error(`Question "${normalizedTitle || 'untitled'}" is missing a title or problem statement`);
        }

        const year = Number(questionData.year) || cycleYear;
        const payload = {
            ...questionData,
            title: normalizedTitle,
            problemStatement,
            company,
            year,
            batch: questionData.batch || `${year - 1}–${year}`,
            dataOrigin: questionData.dataOrigin || 'pipeline',
            isNovel: questionData.isNovel !== undefined
                ? Boolean(questionData.isNovel)
                : (!questionData.matchedProblems || questionData.matchedProblems.length === 0)
        };
        delete payload._id;
        delete payload.selftext;

        // Validate before touching the database so a bad record never deletes a good one
        await new Question(payload).validate();

        const primaryMatchedName = questionData.matchedProblems?.[0]?.problemName;
        const identityOr = [{ title: new RegExp(`^${escapeRegex(normalizedTitle)}$`, 'i') }];
        if (primaryMatchedName) {
            identityOr.push({ 'matchedProblems.problemName': primaryMatchedName });
        }

        // Scoped strictly to this company; updating in place keeps the same _id
        const existing = await Question.findOne({ company, $or: identityOr }).select('_id');
        if (existing) {
            await Question.updateOne({ _id: existing._id }, { $set: payload }, { runValidators: true });
            return { company, title: normalizedTitle, action: 'replaced', questionId: existing._id, year };
        }

        const created = await Question.create(payload);
        return { company, title: created.title, action: 'inserted', questionId: created._id, year };
    }

    /**
     * Ingests a new hiring cycle batch for a single company
     * 1. Replaces matching questions within THIS company only.
     * 2. Preserves all other companies completely.
     * 3. Prunes questions older than 2 years for THIS company.
     */
    async syncCompanyHiringCycle(company, newQuestions = [], cycleYear = this.currentYear) {
        if (!company) {
            throw new Error('Target company must be specified for hiring cycle sync');
        }

        const results = {
            company,
            cycleYear,
            retentionWindow: `${cycleYear - 2} – ${cycleYear}`,
            inserted: 0,
            replaced: 0,
            failed: 0,
            prunedExpired: 0,
            details: []
        };

        // 1. Process and ingest questions for this company; one bad record never aborts the batch
        for (const q of newQuestions) {
            try {
                const op = await this.ingestCompanyQuestion(company, q, cycleYear);
                if (op.action === 'replaced') {
                    results.replaced++;
                } else {
                    results.inserted++;
                }
                results.details.push(op);
            } catch (err) {
                results.failed++;
                results.details.push({ company, title: q?.title || null, action: 'failed', error: err.message });
            }
        }

        // 2. Enforce 2-year retention for this company only
        const retentionResult = await this.enforceRollingRetention(company, cycleYear);
        results.prunedExpired = retentionResult.prunedCount;

        // 3. Count total active questions for this company
        results.totalActiveQuestions = await Question.countDocuments({ company });

        return results;
    }

    /**
     * Audit database question retention distribution by company and year
     */
    async getRetentionAudit(currentYear = this.currentYear) {
        const minYear = currentYear - 2;

        const audit = await Question.aggregate([
            {
                $group: {
                    _id: { company: '$company', year: '$year' },
                    count: { $sum: 1 }
                }
            },
            {
                $sort: { '_id.company': 1, '_id.year': -1 }
            }
        ]);

        const totalActive = await Question.countDocuments({ year: { $gte: minYear } });
        const totalExpired = await Question.countDocuments({ year: { $lt: minYear } });

        return {
            currentYear,
            minRetainedYear: minYear,
            retentionPolicy: 'Past 2 Years (Rolling)',
            totalActiveInWindow: totalActive,
            totalExpiredLegacy: totalExpired,
            distribution: audit
        };
    }

    /**
     * Run full automated sync across all active company feeds
     */
    async runScheduledSync() {
        if (this.isRunning) {
            console.log('[PIPELINE SCHEDULER] Sync already in progress, skipping cycle.');
            return { skipped: true, reason: 'Already in progress' };
        }

        this.isRunning = true;
        this.lastRunAt = new Date();
        console.log(`[PIPELINE SCHEDULER] Automated sync initiated at ${this.lastRunAt.toISOString()}`);

        try {
            // 1. Enforce 2-year rolling retention
            const retention = await this.enforceRollingRetention(null, this.currentYear);
            console.log(`[PIPELINE SCHEDULER] Pruned ${retention.prunedCount} questions older than ${retention.minRetainedYear}.`);

            // 2. Load the reviewed ETL output
            const loaded = await this.loadApprovedFeeds();
            const { syncedCompanies, totalInserted, totalReplaced, totalFailed } = loaded.questions;

            console.log(`[PIPELINE SCHEDULER] Automated sync complete. Processed ${syncedCompanies} enterprises, ${totalReplaced} updated, ${totalInserted} new.`);

            this.isRunning = false;
            return {
                success: true,
                executedAt: this.lastRunAt,
                prunedExpired: retention.prunedCount,
                syncedCompanies,
                totalReplaced,
                totalInserted,
                totalFailed,
                topicReports: loaded.topicReports
            };
        } catch (err) {
            this.isRunning = false;
            console.error('[PIPELINE SCHEDULER] Error during scheduled sync:', err);
            throw err;
        }
    }

    /**
     * Remove any MongoDB documents whose company is not one of the 9 active target companies.
     */
    async pruneNonTargetCompanies() {
        const [companiesRes, questionsRes, reportsRes] = await Promise.all([
            Company.deleteMany({ name: { $nin: TARGET_COMPANIES } }),
            Question.deleteMany({ company: { $nin: TARGET_COMPANIES } }),
            TopicReport.deleteMany({ company: { $nin: TARGET_COMPANIES } })
        ]);
        return {
            companiesDeleted: companiesRes.deletedCount || 0,
            questionsDeleted: questionsRes.deletedCount || 0,
            topicReportsDeleted: reportsRes.deletedCount || 0
        };
    }

    /**
     * Ingests output/approved_questions.json and output/approved_topic_reports.json.
     * Used by the scheduler, POST /api/pipeline/trigger-now and the seed script.
     */
    async loadApprovedFeeds() {
        const questions = { syncedCompanies: 0, totalInserted: 0, totalReplaced: 0, totalFailed: 0, feedFound: false };
        const feed = readFeed(APPROVED_FEED_PATH);
        if (Array.isArray(feed)) {
            questions.feedFound = true;
            const companyMap = {};
            for (const item of feed) {
                if (!item.company || !isTargetCompany(item.company)) continue;
                (companyMap[item.company] ||= []).push(item);
            }
            for (const [comp, qList] of Object.entries(companyMap)) {
                const syncRes = await this.syncCompanyHiringCycle(comp, qList, this.currentYear);
                questions.syncedCompanies++;
                questions.totalInserted += syncRes.inserted;
                questions.totalReplaced += syncRes.replaced;
                questions.totalFailed += syncRes.failed;
            }
        }

        const reports = readFeed(APPROVED_TOPICS_PATH);
        const filteredReports = Array.isArray(reports) ? reports.filter(r => isTargetCompany(r?.company)) : [];
        const topicReports = await this.syncTopicReports(filteredReports);
        return { questions, topicReports: { ...topicReports, feedFound: Array.isArray(reports) } };
    }

    /**
     * Upserts topic reports by their source post URL and prunes ones older than two years.
     */
    async syncTopicReports(reports) {
        let upserted = 0;
        let failed = 0;
        for (const report of reports) {
            try {
                await new TopicReport(report).validate();
                await TopicReport.updateOne({ sourceUrl: report.sourceUrl }, { $set: report }, { upsert: true, runValidators: true });
                upserted++;
            } catch (err) {
                failed++;
            }
        }
        const cutoff = new Date(Date.now() - 2 * 365 * 24 * 60 * 60 * 1000);
        const pruned = (await TopicReport.deleteMany({ postedAt: { $lt: cutoff } })).deletedCount;
        return { upserted, failed, pruned };
    }

    /**
     * Start the automated background scheduler
     */
    startAutomatedWorker({ intervalHours = 24, runOnStart = false } = {}) {
        this.intervalHours = intervalHours;
        const intervalMs = intervalHours * 60 * 60 * 1000;

        if (this.schedulerInterval) {
            clearInterval(this.schedulerInterval);
        }

        this.nextRunAt = new Date(Date.now() + intervalMs);

        if (runOnStart) {
            this.runScheduledSync().catch(console.error);
        }

        this.schedulerInterval = setInterval(() => {
            this.nextRunAt = new Date(Date.now() + intervalMs);
            this.runScheduledSync().catch(console.error);
        }, intervalMs);

        console.log(`[PIPELINE SCHEDULER] Background worker initialized. Frequency: Every ${intervalHours} hour(s). Next automated run: ${this.nextRunAt.toISOString()}`);
    }

    /**
     * Get scheduler status
     */
    getSchedulerStatus() {
        return {
            active: !!this.schedulerInterval,
            intervalHours: this.intervalHours,
            lastRunAt: this.lastRunAt,
            nextRunAt: this.nextRunAt,
            isCurrentlyRunning: this.isRunning,
            retentionPolicy: 'Past 2 Years (Rolling)',
            feedPath: path.relative(path.join(__dirname, '../..'), APPROVED_FEED_PATH),
            feedAvailable: fs.existsSync(APPROVED_FEED_PATH),
            topicFeedAvailable: fs.existsSync(APPROVED_TOPICS_PATH)
        };
    }
}

module.exports = new PipelineSyncService();
