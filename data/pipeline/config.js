const path = require('path');

const ROOT = __dirname;

module.exports = {
    // Subreddits where Indian campus / new-grad interview experiences are posted
    subreddits: ['developersIndia', 'leetcode', 'cscareerquestionsIN', 'csMajors'],

    // Posts are kept for prefiltering only if their title matches this
    titlePattern: /interview|assessment|\bOA\b|\bround|\bNQT\b|placement|experience|\boffer|selected|rejected|hackwithinfy|\bgenc\b|\bSDE\b|\bintern/i,

    arcticShift: {
        baseUrl: 'https://arctic-shift.photon-reddit.com/api/posts/search',
        userAgent: 'SarathiETL/1.0 (campus placement prep; github.com/vishesh-0406/Sarathi)',
        pageSize: 'auto',     // 100-1000 posts per request
        delayMs: 1200,          // be gentle: this is a free community service
        maxRetries: 4,
        requestTimeoutMs: 30000
    },

    // Posts shorter than this rarely contain usable questions
    minPostLength: 300,

    // Used only by the optional paid mode (--extractor api)
    extraction: {
        // Override with SARATHI_EXTRACT_MODEL, e.g. claude-haiku-4-5 for a cheaper run
        model: process.env.SARATHI_EXTRACT_MODEL || 'claude-opus-5-5',
        effort: process.env.SARATHI_EXTRACT_EFFORT || 'low',
        maxTokens: 16000,
        // Rough price per million tokens for the default model, used only for dry-run estimates
        pricePerMTok: { input: 4, output: 20 },
        estimatedOutputTokensPerPost: 900
    },

    // Questions below this model confidence are dropped before review
    minConfidence: 0.5,

    paths: {
        stateDir: path.join(ROOT, 'state'),
        rawPosts: path.join(ROOT, 'state', 'raw_posts.json'),
        fetchCursors: path.join(ROOT, 'state', 'fetch_cursors.json'),
        extractions: path.join(ROOT, 'state', 'extractions.json'),
        toExtract: path.join(ROOT, 'state', 'to_extract.json'),
        chatExtractions: path.join(ROOT, 'state', 'chat_extractions.json'),
        reviewLog: path.join(ROOT, 'state', 'review_log.json'),
        outputDir: path.join(ROOT, 'output'),
        candidates: path.join(ROOT, 'output', 'candidates.json'),
        approved: path.join(ROOT, 'output', 'approved_questions.json'),
        approvedTopics: path.join(ROOT, 'output', 'approved_topic_reports.json')
    }
};
