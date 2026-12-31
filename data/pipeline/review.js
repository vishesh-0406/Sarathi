/**
 * LOAD gate: a human approves or rejects every extracted item before it can reach the app,
 * or `--auto` applies deterministic quality + deduplication rules to approve unique items.
 *  - questions      -> output/approved_questions.json
 *  - topic reports  -> output/approved_topic_reports.json (feed the hiring-trend view)
 * The backend ingests both files (admin: POST /api/pipeline/trigger-now, or `npm run seed`).
 *
 * Usage:
 *   node pipeline/review.js            # interactive review of pending items
 *   node pipeline/review.js --auto     # auto-approve unique, high-confidence items & reject noise/dupes
 *   node pipeline/review.js --list     # summary only (also rewrites the approved files)
 */
const readline = require('readline/promises');
const config = require('./config');
const { readJson, writeJson } = require('./lib/store');
const { COMPANY_NAMES } = require('./lib/companies');

const TARGET_COMPANIES = new Set(COMPANY_NAMES.map(c => c.toLowerCase()));
const isTargetCompany = (name) => TARGET_COMPANIES.has(String(name || '').trim().toLowerCase());

const STOPWORDS = new Set([
    'a', 'an', 'the', 'and', 'or', 'of', 'to', 'in', 'on', 'at', 'for', 'with',
    'you', 'your', 'me', 'tell', 'about', 'time', 'describe', 'explain', 'how',
    'what', 'when', 'where', 'why', 'did', 'do', 'was', 'were', 'is', 'are',
    'worked', 'had', 'have', 'that', 'this', 'from', 'by', 'as', 'into'
]);

const GENERIC_SOFT_TOPICS = new Set(['HR & Behavioural', 'Resume & Projects']);

function tokenSet(text) {
    return new Set(
        String(text || '')
            .toLowerCase()
            .replace(/[^a-z0-9\s]+/g, ' ')
            .split(/\s+/)
            .filter(w => w.length > 1 && !STOPWORDS.has(w))
    );
}

function jaccardSimilarity(setA, setB) {
    if (setA.size === 0 || setB.size === 0) return 0;
    let intersection = 0;
    for (const item of setA) if (setB.has(item)) intersection++;
    return intersection / (setA.size + setB.size - intersection);
}

function isDuplicateQuestion(question, acceptedForBucket) {
    const slug = question.matchedProblems?.[0]?.slug;
    if (slug && acceptedForBucket.slugs.has(slug)) return 'duplicate LeetCode problem';

    const titleTokens = tokenSet(question.title);
    const stmtTokens = tokenSet(question.problemStatement);
    for (const prev of acceptedForBucket.items) {
        if (jaccardSimilarity(titleTokens, prev.titleTokens) >= 0.75) return 'duplicate title';
        if (jaccardSimilarity(stmtTokens, prev.stmtTokens) >= 0.7) return 'near-duplicate statement';
    }
    return null;
}

function autoReviewCandidates(candidates, { minConfidence = 0.7 } = {}) {
    const stats = { approved: 0, rejected: 0, keptExisting: 0, reasons: {} };
    const acceptedBuckets = new Map(); // `${company}|${category}` -> { slugs: Set, items: [] }
    const seenTopicReports = new Set();
    const softTopicPerPost = new Map(); // `${sourceUrl}|${topic}` -> count

    const getBucket = (company, category) => {
        const key = `${company}|${category}`;
        if (!acceptedBuckets.has(key)) acceptedBuckets.set(key, { slugs: new Set(), items: [] });
        return acceptedBuckets.get(key);
    };

    const recordApprovedQuestion = (q) => {
        const bucket = getBucket(q.company, q.category);
        const slug = q.matchedProblems?.[0]?.slug;
        if (slug) bucket.slugs.add(slug);
        bucket.items.push({ titleTokens: tokenSet(q.title), stmtTokens: tokenSet(q.problemStatement) });
        if (q.category === 'Interview' && GENERIC_SOFT_TOPICS.has(q.topic)) {
            const k = `${q.sourceUrl}|${q.topic}`;
            softTopicPerPost.set(k, (softTopicPerPost.get(k) || 0) + 1);
        }
    };

    // Index already-approved items first so pending items deduplicate against them
    for (const cand of candidates) {
        if (cand.status !== 'approved') continue;
        stats.keptExisting++;
        if (cand.kind === 'topics') seenTopicReports.add(`${cand.report?.company}|${cand.report?.sourceUrl}`);
        else if (cand.question) recordApprovedQuestion(cand.question);
    }

    const reject = (cand, reason) => {
        cand.status = 'rejected';
        stats.rejected++;
        stats.reasons[reason] = (stats.reasons[reason] || 0) + 1;
        return reason;
    };

    const decisions = [];
    for (const cand of candidates) {
        if (cand.status !== 'pending') {
            if (cand.status === 'rejected') stats.keptExisting++;
            continue;
        }

        if (cand.kind === 'topics') {
            const r = cand.report;
            if (!isTargetCompany(r?.company)) {
                decisions.push({ candidateId: cand.candidateId, decision: 'rejected', reason: reject(cand, 'non-target company') });
                continue;
            }
            const key = `${r?.company}|${r?.sourceUrl}`;
            if (!r?.sourceUrl || !r?.signals?.length) {
                decisions.push({ candidateId: cand.candidateId, decision: 'rejected', reason: reject(cand, 'empty topic report') });
            } else if (seenTopicReports.has(key)) {
                decisions.push({ candidateId: cand.candidateId, decision: 'rejected', reason: reject(cand, 'duplicate topic report') });
            } else {
                seenTopicReports.add(key);
                cand.status = 'approved';
                stats.approved++;
                decisions.push({ candidateId: cand.candidateId, decision: 'approved', reason: 'valid topic report' });
            }
            continue;
        }

        const q = cand.question;
        if (q && !isTargetCompany(q.company)) {
            decisions.push({ candidateId: cand.candidateId, decision: 'rejected', reason: reject(cand, 'non-target company') });
            continue;
        }
        if (!q || !q.sourceUrl || !q.problemStatement || q.problemStatement.trim().length < 25) {
            decisions.push({ candidateId: cand.candidateId, decision: 'rejected', reason: reject(cand, 'incomplete statement') });
            continue;
        }
        const conf = q.provenance?.confidence ?? 0;
        if (conf < minConfidence) {
            decisions.push({ candidateId: cand.candidateId, decision: 'rejected', reason: reject(cand, 'low confidence') });
            continue;
        }
        if (q.category === 'DSA' && q.provenance?.detailLevel === 'mention' && !(q.matchedProblems?.length)) {
            decisions.push({ candidateId: cand.candidateId, decision: 'rejected', reason: reject(cand, 'vague mention') });
            continue;
        }

        // Cap repetitive generic HR / Resume prompts from the same post
        if (q.category === 'Interview' && GENERIC_SOFT_TOPICS.has(q.topic)) {
            const cap = q.topic === 'Resume & Projects' ? 1 : 2;
            const postTopicKey = `${q.sourceUrl}|${q.topic}`;
            if ((softTopicPerPost.get(postTopicKey) || 0) >= cap) {
                decisions.push({ candidateId: cand.candidateId, decision: 'rejected', reason: reject(cand, 'repetitive generic prompt in same post') });
                continue;
            }
        }

        const dupReason = isDuplicateQuestion(q, getBucket(q.company, q.category));
        if (dupReason) {
            decisions.push({ candidateId: cand.candidateId, decision: 'rejected', reason: reject(cand, dupReason) });
            continue;
        }

        recordApprovedQuestion(q);
        cand.status = 'approved';
        stats.approved++;
        decisions.push({ candidateId: cand.candidateId, decision: 'approved', reason: 'unique high-confidence question' });
    }

    return { stats, decisions };
}

const showQuestion = (q) => {
    const p = q.provenance;
    console.log(`QUESTION • ${q.company} • ${q.category} / ${q.topic} • ${q.difficulty} • ${q.round}`);
    console.log(`Title: ${q.title}${q.matchedProblems?.[0] ? `   (LeetCode: ${q.matchedProblems[0].problemName})` : ''}`);
    console.log(`Detail: ${p.detailLevel} • confidence ${p.confidence} • reported in ${p.reportCount} post(s) • test cases: ${q.testCases.length}`);
    console.log(`\n${q.problemStatement.slice(0, 900)}${q.problemStatement.length > 900 ? ' …' : ''}\n`);
    p.sources.forEach(s => console.log(`  source: ${s.url}  (${s.postedAt.slice(0, 10)}) "${s.postTitle.slice(0, 70)}"`));
};

const showTopics = (r) => {
    console.log(`TOPIC SIGNALS • ${r.company} • ${r.year} • ${r.role || 'role not stated'} (${r.hiringType})`);
    const byRound = {};
    for (const s of r.signals) (byRound[s.roundName] ||= []).push(`${s.category}: ${s.topic}`);
    for (const [round, items] of Object.entries(byRound)) console.log(`  ${round}: ${[...new Set(items)].join(', ')}`);
    console.log(`\n  source: ${r.sourceUrl}  (${r.postedAt.slice(0, 10)}) "${r.postTitle.slice(0, 70)}"`);
};

function writeApproved(candidates) {
    const approved = candidates.filter(c => {
        if (c.status !== 'approved') return false;
        const company = c.kind === 'topics' ? c.report?.company : c.question?.company;
        return isTargetCompany(company);
    });
    const questions = approved.filter(c => c.kind !== 'topics').map(c => c.question);
    const topicReports = approved.filter(c => c.kind === 'topics').map(c => c.report);
    writeJson(config.paths.approved, questions);
    writeJson(config.paths.approvedTopics, topicReports);
    return { questions: questions.length, topicReports: topicReports.length };
}

async function main() {
    const candidates = readJson(config.paths.candidates, []);
    const reviewLog = readJson(config.paths.reviewLog, {});
    const pending = candidates.filter(c => c.status === 'pending');

    const counts = candidates.reduce((acc, c) => ({ ...acc, [c.status]: (acc[c.status] || 0) + 1 }), {});
    console.log(`Review queue: ${candidates.length} items`, counts);
    if (process.argv.includes('--list') || pending.length === 0) {
        const written = writeApproved(candidates);
        console.log(`Approved files: ${written.questions} questions, ${written.topicReports} topic reports.`);
        return;
    }

    if (process.argv.includes('--auto')) {
        const { stats, decisions } = autoReviewCandidates(candidates);
        const now = new Date().toISOString();
        for (const d of decisions) {
            reviewLog[d.candidateId] = { decision: d.decision, reason: d.reason, mode: 'auto', decidedAt: now };
        }
        writeJson(config.paths.reviewLog, reviewLog);
        writeJson(config.paths.candidates, candidates);
        const written = writeApproved(candidates);
        console.log(`Auto-review complete: ${stats.approved} approved, ${stats.rejected} rejected (${stats.keptExisting} kept existing).`);
        if (Object.keys(stats.reasons).length) console.log('Rejection breakdown:', stats.reasons);
        console.log(`Approved files now hold ${written.questions} questions and ${written.topicReports} topic reports.`);
        console.log('Load them: `npm run seed` in backend/, or POST /api/pipeline/trigger-now as an admin.');
        return;
    }

    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    console.log('Open the source link and check the item matches the post before approving.');
    console.log('Keys: [a]pprove  [r]eject  [s]kip  [q]uit');

    for (let i = 0; i < pending.length; i++) {
        console.log('\n' + '-'.repeat(80));
        console.log(`[${i + 1}/${pending.length}]`);
        if (pending[i].kind === 'topics') showTopics(pending[i].report);
        else showQuestion(pending[i].question);

        const answer = (await rl.question('Decision> ')).trim().toLowerCase();
        if (answer === 'q') break;
        if (answer !== 'a' && answer !== 'r') continue;
        pending[i].status = answer === 'a' ? 'approved' : 'rejected';
        reviewLog[pending[i].candidateId] = { decision: pending[i].status, decidedAt: new Date().toISOString() };
        // Save after every decision so quitting never loses work
        writeJson(config.paths.reviewLog, reviewLog);
        writeJson(config.paths.candidates, candidates);
    }
    rl.close();

    const written = writeApproved(candidates);
    console.log(`\nApproved files now hold ${written.questions} questions and ${written.topicReports} topic reports.`);
    console.log('Load them: `npm run seed` in backend/, or POST /api/pipeline/trigger-now as an admin.');
}

if (require.main === module) {
    main().catch(err => {
        console.error(err.message);
        process.exit(1);
    });
}

module.exports = { autoReviewCandidates };
