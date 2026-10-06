/**
 * Rebuilds output/candidates.json from every successful extraction, keeping earlier review
 * decisions. Shared by run.js (API mode) and importExtractions.js (chat mode).
 */
const path = require('path');
const config = require('../config');
const { readJson, writeJson } = require('./store');
const { normalizeExtraction, mergeCandidates } = require('../transform/normalize');

async function buildCandidates({ offline = false } = {}) {
    const rawStore = readJson(config.paths.rawPosts, {});
    const extractions = readJson(config.paths.extractions, {});
    const reviewLog = readJson(config.paths.reviewLog, {});
    const catalog = readJson(path.join(__dirname, '..', '..', 'leetcode_cache.json'), []);

    const all = [];
    const skipCounts = {};
    for (const [postId, ext] of Object.entries(extractions)) {
        if (!ext.ok || !rawStore[postId]) continue;
        const { questions, topicReport, skipped } = await normalizeExtraction(rawStore[postId], ext.data, { catalog, model: ext.model, offline });
        all.push(...questions);
        if (topicReport) all.push(topicReport);
        for (const reason of skipped) skipCounts[reason] = (skipCounts[reason] || 0) + 1;
    }

    const { candidates } = mergeCandidates([], all);
    for (const cand of candidates) cand.status = reviewLog[cand.candidateId]?.decision || 'pending';
    writeJson(config.paths.candidates, candidates);

    const count = (kind, status) => candidates.filter(c => c.kind === kind && (!status || c.status === status)).length;
    return {
        questions: count('question'),
        topicReports: count('topics'),
        pending: candidates.filter(c => c.status === 'pending').length,
        skipCounts
    };
}

module.exports = { buildCandidates };
