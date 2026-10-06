/**
 * LOAD gate: a human approves or rejects every extracted item before it can reach the app.
 *  - questions      -> output/approved_questions.json
 *  - topic reports  -> output/approved_topic_reports.json (feed the hiring-trend view)
 * The backend ingests both files (admin: POST /api/pipeline/trigger-now, or `npm run seed`).
 *
 * Usage:
 *   node pipeline/review.js            # interactive review of pending items
 *   node pipeline/review.js --list     # summary only (also rewrites the approved files)
 */
const readline = require('readline/promises');
const config = require('./config');
const { readJson, writeJson } = require('./lib/store');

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
    const approved = candidates.filter(c => c.status === 'approved');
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

main().catch(err => {
    console.error(err.message);
    process.exit(1);
});
