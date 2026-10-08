/**
 * TRANSFORM step 3: map extractions to Sarathi records.
 *  - Concrete questions become Question documents (DSA matched to LeetCode; aptitude kept as
 *    "reported" questions without invented options).
 *  - Topics mentioned without a specific question (and questions too vague to practise) become
 *    topic reports, which feed the per-company hiring-trend view.
 * Duplicates reported in several posts are merged.
 */
const crypto = require('crypto');
const config = require('../config');
const { TOPICS } = require('../lib/extractionSchema');
const { matchProblem } = require('../../matchers/leetcodeMatcher');
const { getOrFetchExamples, getOrFetchDescription, loadCache } = require('../../matchers/leetcodeDescriptionFetcher');

const ROUND_LABELS = {
    online_assessment: 'Online Assessment',
    technical: 'Technical Round',
    managerial: 'Managerial Round',
    hr: 'HR Round',
    group_discussion: 'Group Discussion',
    other: 'Interview Round'
};

const normKey = (text) => String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const hash = (text) => crypto.createHash('sha1').update(text).digest('hex').slice(0, 16);

const candidateId = (company, category, title) => hash(`${company}|${category}|${normKey(title)}`);

// A topic outside its category's list (should not happen with validated input) falls back safely
const safeTopic = (category, topic) => (TOPICS[category]?.includes(topic) ? topic : TOPICS[category]?.at(-1) || 'Other');

/**
 * Converts one extraction into { questions, topicReport, skipped }.
 * `options.offline` avoids network calls for missing LeetCode descriptions.
 */
async function normalizeExtraction(post, extraction, { catalog, model, offline = false } = {}) {
    const questions = [];
    const signals = [];
    const skipped = [];

    if (!extraction.is_first_hand_interview_experience) return { questions, topicReport: null, skipped: ['not a first-hand experience'] };
    if (!extraction.company || extraction.company === 'Other') return { questions, topicReport: null, skipped: ['company not supported'] };
    if (extraction.confidence < config.minConfidence) return { questions, topicReport: null, skipped: ['low confidence'] };

    const postYear = new Date(post.createdAt).getUTCFullYear();
    const year = extraction.year && extraction.year <= postYear && extraction.year >= postYear - 3 ? extraction.year : postYear;
    const descriptions = loadCache();
    const source = { platform: 'reddit', url: post.url, postedAt: post.createdAt, postTitle: post.title };

    for (const round of extraction.rounds || []) {
        const roundName = round.round_name || ROUND_LABELS[round.round_type] || 'Interview Round';

        for (const t of round.topics_mentioned || []) {
            signals.push({ category: t.category, topic: safeTopic(t.category, t.topic), roundType: round.round_type, roundName });
        }

        for (const q of round.questions || []) {
            const topic = safeTopic(q.category, q.topic);
            // Only match when the extractor named a LeetCode problem: a null guess means "variant or
            // not a LeetCode problem", and fuzzy-matching the short title would attach wrong test cases
            let match = null;
            if (q.category === 'DSA' && q.leetcode_title_guess) {
                match = await matchProblem(q.leetcode_title_guess, '', catalog);
            }

            // Too vague to practise, but still tells students what was asked about
            if (q.detail_level === 'mention' && !match) {
                signals.push({ category: q.category, topic, roundType: round.round_type, roundName });
                skipped.push('mention kept as topic signal');
                continue;
            }

            const catalogEntry = match ? catalog.find(p => p.slug === match.slug) : null;
            let statement = q.text;
            let testCases = [];
            if (match) {
                const description = descriptions[match.slug] || (offline ? null : await getOrFetchDescription(match.slug));
                // Use the canonical statement when the post only summarised the problem
                if (description && q.detail_level !== 'full_statement') statement = description;
                // Official LeetCode examples only; never invented cases
                testCases = await getOrFetchExamples(match.slug, { offline });
            }

            const title = match ? match.problemName.replace(/^\d+\.\s*/, '') : q.short_title;
            const difficulty = catalogEntry?.difficulty || (q.difficulty === 'Unknown' ? 'Medium' : q.difficulty);
            signals.push({ category: q.category, topic, roundType: round.round_type, roundName });

            questions.push({
                candidateId: candidateId(extraction.company, q.category, title),
                kind: 'question',
                status: 'pending',
                question: {
                    company: extraction.company,
                    title,
                    problemStatement: statement,
                    constraints: [],
                    testCases,
                    // Aptitude from posts never has trustworthy options, so none are invented
                    options: [],
                    category: q.category,
                    topic,
                    difficulty,
                    round: roundName,
                    roundType: round.round_type,
                    recollectionType: q.detail_level === 'full_statement' ? 'original' : 'randomised',
                    year,
                    batch: `${year - 1}–${year}`,
                    source: `r/${post.subreddit}`,
                    sourceUrl: post.url,
                    matchedProblems: match ? [match] : [],
                    isNovel: q.category === 'DSA' && !match,
                    novelDescription: q.category === 'DSA' && !match ? 'No equivalent LeetCode problem was found for this question.' : undefined,
                    dataOrigin: 'pipeline',
                    provenance: {
                        reportCount: 1,
                        sources: [source],
                        extractedBy: model || 'unknown',
                        confidence: extraction.confidence,
                        detailLevel: q.detail_level,
                        role: extraction.role,
                        hiringType: extraction.hiring_type
                    }
                }
            });
        }
    }

    const topicReport = signals.length === 0 ? null : {
        candidateId: hash(`topics|${post.id}`),
        kind: 'topics',
        status: 'pending',
        report: {
            company: extraction.company,
            year,
            postedAt: post.createdAt,
            sourceUrl: post.url,
            postTitle: post.title,
            subreddit: post.subreddit,
            role: extraction.role,
            hiringType: extraction.hiring_type,
            signals
        }
    };

    return { questions, topicReport, skipped };
}

// Merges question candidates describing the same question (same company/category/title) across posts
function mergeCandidates(existing, incoming) {
    const byId = new Map(existing.map(c => [c.candidateId, c]));
    let added = 0;
    let merged = 0;

    for (const cand of incoming) {
        const current = byId.get(cand.candidateId);
        if (!current) {
            byId.set(cand.candidateId, cand);
            added++;
            continue;
        }
        if (cand.kind !== 'question') continue;
        const known = new Set(current.question.provenance.sources.map(s => s.url));
        const fresh = cand.question.provenance.sources.filter(s => !known.has(s.url));
        if (fresh.length === 0) continue;
        current.question.provenance.sources.push(...fresh);
        current.question.provenance.reportCount = current.question.provenance.sources.length;
        // Prefer the most detailed recollection of the problem
        if (current.question.recollectionType !== 'original' && cand.question.recollectionType === 'original') {
            current.question.problemStatement = cand.question.problemStatement;
            current.question.recollectionType = 'original';
        }
        merged++;
    }

    return { candidates: [...byId.values()], added, merged };
}

module.exports = { normalizeExtraction, mergeCandidates, candidateId };
