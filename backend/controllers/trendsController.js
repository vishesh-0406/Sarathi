const Question = require('../models/Question');
const Company = require('../models/Company');
const TopicReport = require('../models/TopicReport');
const { escapeRegex, errorDetail } = require('../utils/security');

const MONTH_MS = 30.44 * 24 * 60 * 60 * 1000;
// Below this many reports per half, a "rising/falling" label would be noise
const MIN_REPORTS_FOR_TREND = 3;

const quarterOf = (date) => `${date.getUTCFullYear()}-Q${Math.floor(date.getUTCMonth() / 3) + 1}`;

/**
 * @desc    Site-wide counts for the home page and navbar (all computed, nothing hardcoded)
 * @route   GET /api/stats
 * @access  Public
 */
const getStats = async (req, res) => {
    try {
        const [companies, byCategory, topicReports, latest, sourcePosts] = await Promise.all([
            Company.countDocuments(),
            Question.aggregate([{ $group: { _id: '$category', count: {$sum: 1 } } }]),
            TopicReport.countDocuments(),
            TopicReport.findOne().sort({ postedAt: -1 }).select('postedAt').lean(),
            Question.distinct('provenance.sources.url')
        ]);
        const categories = Object.fromEntries(byCategory.map(c => [c._id, c.count]));

        res.json({
            companies,
            questions: Object.values(categories).reduce((a, b) => a + b, 0),
            byCategory: { DSA: categories.DSA || 0, Aptitude: categories.Aptitude || 0, Interview: categories.Interview || 0 },
            topicReports,
            sourcePosts: new Set([...sourcePosts]).size,
            latestReportAt: latest?.postedAt || null
        });
    } catch (error) {
        res.status(500).json({ message: 'Failed to load stats', error: errorDetail(error) });
    }
};

/**
 * @desc    Hiring trends for one company over the last 24 months, built only from reviewed
 *          Reddit reports: topic frequency per category, rising/falling topics, round mix,
 *          report volume per quarter (hiring seasons) and the most-reported questions.
 * @route   GET /api/companies/:company/trends
 * @access  Public
 */
const getCompanyTrends = async (req, res) => {
    try {
        const companyRegex = new RegExp(`^${escapeRegex(req.params.company.trim())}$`, 'i');
        const now = Date.now();
        const since = new Date(now - 24 * MONTH_MS);
        const midpoint = new Date(now - 12 * MONTH_MS);

        const [reports, questions] = await Promise.all([
            TopicReport.find({ company: companyRegex, postedAt: { $gte: since } }).sort({ postedAt: -1 }).lean(),
            Question.find({ company: companyRegex, dataOrigin: 'pipeline' })
                .select('title category topic difficulty round sourceUrl provenance.reportCount provenance.sources')
                .lean()
        ]);

        const recentReports = reports.filter(r => r.postedAt >= midpoint).length;
        const previousReports = reports.length - recentReports;

        // Topic frequency: number of distinct posts that mention each topic
        const topicMap = new Map();
        const roundMap = new Map();
        const quarterMap = new Map();
        for (const report of reports) {
            const isRecent = report.postedAt >= midpoint;
            const seenTopics = new Set();
            const seenRounds = new Set();
            for (const s of report.signals) {
                const key = `${s.category}|${s.topic}`;
                if (!seenTopics.has(key)) {
                    seenTopics.add(key);
                    const entry = topicMap.get(key) || { category: s.category, topic: s.topic, reports: 0, recent: 0, previous: 0 };
                    entry.reports++;
                    entry[isRecent ? 'recent' : 'previous']++;
                    topicMap.set(key, entry);
                }
                if (s.roundType && !seenRounds.has(s.roundType)) {
                    seenRounds.add(s.roundType);
                    roundMap.set(s.roundType, (roundMap.get(s.roundType) || 0) + 1);
                }
            }
            const quarter = quarterOf(new Date(report.postedAt));
            quarterMap.set(quarter, (quarterMap.get(quarter) || 0) + 1);
        }

        const share = (n, total) => (total ? Math.round((n / total) * 100) : 0);
        const trendLabel = (t) => {
            if (recentReports < MIN_REPORTS_FOR_TREND || previousReports < MIN_REPORTS_FOR_TREND) return null;
            const diff = share(t.recent, recentReports) - share(t.previous, previousReports);
            if (t.previous === 0 && t.recent > 0) return 'new';
            if (diff >= 15) return 'rising';
            if (diff <= -15) return 'falling';
            return 'steady';
        };

        const topics = [...topicMap.values()]
            .map(t => ({ ...t, share: share(t.reports, reports.length), trend: trendLabel(t) }))
            .sort((a, b) => b.reports - a.reports);
        const topicsByCategory = { DSA: [], Aptitude: [], Interview: [] };
        for (const t of topics) topicsByCategory[t.category]?.push(t);

        // Last 8 quarters, oldest first, pinned to the 1st of the month to avoid 31st-day rollover
        const quarters = [];
        const base = new Date(now);
        for (let i = 7; i >= 0; i--) {
            const d = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() - i * 3, 1));
            const q = quarterOf(d);
            if (!quarters.some(x => x.quarter === q)) quarters.push({ quarter: q, reports: quarterMap.get(q) || 0 });
        }

        const mostReported = [...questions]
            .sort((a, b) => (b.provenance?.reportCount || 1) - (a.provenance?.reportCount || 1))
            .slice(0, 8)
            .map(q => ({
                _id: q._id,
                title: q.title,
                category: q.category,
                topic: q.topic,
                difficulty: q.difficulty,
                round: q.round,
                reportCount: q.provenance?.reportCount || 1,
                sourceUrl: q.sourceUrl
            }));

        res.json({
            company: req.params.company,
            windowMonths: 24,
            hasData: reports.length > 0 || questions.length > 0,
            totals: {
                reports: reports.length,
                recentReports,
                previousReports,
                questions: questions.length,
                byCategory: {
                    DSA: questions.filter(q => q.category === 'DSA').length,
                    Aptitude: questions.filter(q => q.category === 'Aptitude').length,
                    Interview: questions.filter(q => q.category === 'Interview').length
                }
            },
            topicsByCategory,
            rounds: [...roundMap.entries()]
                .map(([roundType, count]) => ({ roundType, reports: count, share: share(count, reports.length) }))
                .sort((a, b) => b.reports - a.reports),
            quarters,
            mostReported,
            latestReports: reports.slice(0, 6).map(r => ({
                postTitle: r.postTitle,
                sourceUrl: r.sourceUrl,
                postedAt: r.postedAt,
                role: r.role,
                hiringType: r.hiringType
            })),
            minReportsForTrend: MIN_REPORTS_FOR_TREND
        });
    } catch (error) {
        res.status(500).json({ message: 'Failed to compute trends', error: errorDetail(error) });
    }
};

module.exports = { getStats, getCompanyTrends };
