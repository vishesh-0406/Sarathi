/**
 * API integration tests. Uses a separate database (never the dev database) and a stubbed
 * email service, so no real emails are sent. Skipped automatically if MongoDB is unreachable.
 *   MONGO_URI_TEST=mongodb://127.0.0.1:27017/sarathi_test npm test
 */
process.env.JWT_SECRET = process.env.JWT_SECRET || 'api-test-secret-at-least-16-chars';
process.env.NODE_ENV = 'test';
process.env.CODE_RUNNER = 'local';

const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const TEST_URI = process.env.MONGO_URI_TEST || 'mongodb://127.0.0.1:27017/sarathi_test';
if (!/test/i.test(TEST_URI)) {
    throw new Error('Refusing to run API tests against a database whose name does not contain "test"');
}

const emailService = require('../services/emailService');
const sentCodes = new Map();
emailService.sendVerificationEmail = async (to, otp) => { sentCodes.set(to, otp); return { success: true }; };
emailService.sendPasswordResetEmail = async (to, otp) => { sentCodes.set(`reset:${to}`, otp); return { success: true }; };

// The email validator does live DNS lookups; tests use a trusted domain to avoid network calls
const EMAIL = 'sarathi.tester@gmail.com';
const PASSWORD = 'correct-horse-battery';

const app = require('../app');
const User = require('../models/User');
const Question = require('../models/Question');

let server;
let baseUrl;
let dbAvailable = true;

const api = async (method, path, { body, token } = {}) => {
    const res = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: body ? JSON.stringify(body) : undefined
    });
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    return { status: res.status, data };
};

test.before(async () => {
    try {
        await mongoose.connect(TEST_URI, { serverSelectionTimeoutMS: 3000 });
    } catch (err) {
        dbAvailable = false;
        return;
    }
    await mongoose.connection.db.dropDatabase();
    await Question.create([
        {
            company: 'Amazon', title: 'Two Sum', category: 'DSA', difficulty: 'Easy', topic: 'Arrays',
            problemStatement: 'Return indices of the two numbers that add up to target.',
            testCases: [
                { input: 'nums = [2,7,11,15], target = 9', output: '[0,1]' },
                { input: 'nums = [3,2,4], target = 6', output: '[1,2]' }
            ]
        },
        {
            company: 'Amazon', title: 'Percentages', category: 'Aptitude', difficulty: 'Easy', topic: 'Quantitative',
            problemStatement: 'What is 10% of 50?', options: ['A) 5', 'B) 10', 'C) 15', 'D) 50'], correctOption: 'A'
        },
        {
            company: 'Amazon', title: 'Ratios', category: 'Aptitude', difficulty: 'Easy', topic: 'Quantitative',
            problemStatement: 'Simplify 2:4.', options: ['A) 1:2', 'B) 2:1', 'C) 1:4', 'D) 4:1'], correctOption: 'A'
        }
    ]);
    await new Promise(resolve => {
        server = app.listen(0, '127.0.0.1', () => {
            baseUrl = `http://127.0.0.1:${server.address().port}/api`;
            resolve();
        });
    });
});

test.after(async () => {
    if (server) server.close();
    if (dbAvailable) {
        await mongoose.connection.db.dropDatabase();
        await mongoose.disconnect();
    }
});

const skipIfNoDb = (t) => {
    if (!dbAvailable) t.skip('MongoDB not reachable');
    return !dbAvailable;
};

let token;

test('register -> wrong OTP is rejected -> correct OTP verifies', async (t) => {
    if (skipIfNoDb(t)) return;

    const reg = await api('POST', '/auth/register', { body: { name: 'Tester', email: EMAIL, password: PASSWORD } });
    assert.equal(reg.status, 201, JSON.stringify(reg.data));
    const otp = sentCodes.get(EMAIL);
    assert.match(otp, /^\d{6}$/);

    const stored = await User.findOne({ email: EMAIL }).select('+emailVerificationOtp');
    assert.notEqual(stored.emailVerificationOtp, otp, 'OTP must be stored hashed');

    const wrong = otp === '000000' ? '111111' : '000000';
    const bad = await api('POST', '/auth/verify-email', { body: { email: EMAIL, otp: wrong } });
    assert.equal(bad.status, 400);
    assert.equal(bad.data.token, undefined);

    const ok = await api('POST', '/auth/verify-email', { body: { email: EMAIL, otp } });
    assert.equal(ok.status, 200, JSON.stringify(ok.data));
    assert.ok(ok.data.token);
    assert.equal(ok.data.user.email, EMAIL);
    token = ok.data.token;
});

test('verify-email on an already-verified account never returns a token (auth bypass fixed)', async (t) => {
    if (skipIfNoDb(t)) return;
    const res = await api('POST', '/auth/verify-email', { body: { email: EMAIL, otp: '123456' } });
    assert.equal(res.status, 400);
    assert.equal(res.data.token, undefined);
});

test('login returns the profile including onboarding state', async (t) => {
    if (skipIfNoDb(t)) return;
    const bad = await api('POST', '/auth/login', { body: { email: EMAIL, password: 'wrong-password' } });
    assert.equal(bad.status, 401);

    const res = await api('POST', '/auth/login', { body: { email: EMAIL, password: PASSWORD } });
    assert.equal(res.status, 200);
    assert.equal(res.data.user.hasCompletedOnboarding, false);
    assert.equal(res.data.user.role, 'user');
});

test('forgot-password does not reveal whether an account exists', async (t) => {
    if (skipIfNoDb(t)) return;
    const unknown = await api('POST', '/auth/forgot-password', { body: { email: 'nobody.here@gmail.com' } });
    assert.equal(unknown.status, 200);
    assert.match(unknown.data.message, /If an account exists/);
});

test('reset codes lock after 5 wrong guesses, even if the next guess is right', async (t) => {
    if (skipIfNoDb(t)) return;
    const req = await api('POST', '/auth/forgot-password', { body: { email: EMAIL } });
    assert.equal(req.status, 200);
    const otp = sentCodes.get(`reset:${EMAIL}`);
    const wrong = otp === '000000' ? '111111' : '000000';

    for (let i = 0; i < 5; i++) {
        const res = await api('POST', '/auth/reset-password', { body: { email: EMAIL, otp: wrong, newPassword: 'another-password' } });
        assert.equal(res.status, 400);
    }
    const locked = await api('POST', '/auth/reset-password', { body: { email: EMAIL, otp, newPassword: 'another-password' } });
    assert.equal(locked.status, 429);

    const login = await api('POST', '/auth/login', { body: { email: EMAIL, password: PASSWORD } });
    assert.equal(login.status, 200, 'password must be unchanged');
});

test('code execution requires sign-in', async (t) => {
    if (skipIfNoDb(t)) return;
    const res = await api('POST', '/code/run', { body: { language: 'python', code: 'print(1)' } });
    assert.equal(res.status, 401);
});

test('submit grades with stored test cases and ignores client-supplied ones', { timeout: 30000 }, async (t) => {
    if (skipIfNoDb(t)) return;
    const q = await Question.findOne({ title: 'Two Sum' });
    const cheat = 'class Solution:\n    def twoSum(self, nums, target):\n        return "x"\n';

    const res = await api('POST', '/code/submit', {
        token,
        body: { language: 'python', code: cheat, questionId: q._id, testCases: [{ input: 'nums = [1], target = 1', output: 'x' }] }
    });
    assert.equal(res.status, 200, JSON.stringify(res.data));
    assert.equal(res.data.passed, false);
    assert.equal(res.data.userRecorded, false);

    const user = await User.findOne({ email: EMAIL });
    assert.equal(user.solvedQuestions.length, 0);
});

test('admin-only routes reject normal users', async (t) => {
    if (skipIfNoDb(t)) return;
    const q = await Question.findOne({ title: 'Two Sum' });
    const del = await api('DELETE', `/questions/${q._id}`, { token });
    assert.equal(del.status, 403);
    const anon = await api('POST', '/pipeline/trigger-now');
    assert.equal(anon.status, 401);
    assert.ok(await Question.findById(q._id), 'question must still exist');
});

test('admins can load pipeline questions; re-syncing updates in place and keeps provenance', async (t) => {
    if (skipIfNoDb(t)) return;
    await User.updateOne({ email: EMAIL }, { role: 'admin' });
    const pipelineQuestion = {
        company: 'Amazon', title: 'LRU Cache', category: 'DSA', difficulty: 'Medium', topic: 'Design',
        problemStatement: 'Design a least-recently-used cache.', round: 'Online Assessment', year: 2026,
        source: 'r/developersIndia', sourceUrl: 'https://www.reddit.com/r/developersIndia/comments/abc123/',
        dataOrigin: 'pipeline',
        provenance: {
            reportCount: 1, extractedBy: 'claude-opus-5-5', confidence: 0.9, detailLevel: 'summary',
            sources: [{ platform: 'reddit', url: 'https://www.reddit.com/r/developersIndia/comments/abc123/', postedAt: '2026-09-20T10:00:00.000Z', postTitle: 'Amazon OA experience' }]
        }
    };
    try {
        const first = await api('POST', '/pipeline/sync-company', { token, body: { company: 'Amazon', questions: [pipelineQuestion] } });
        assert.equal(first.status, 200, JSON.stringify(first.data));
        assert.equal(first.data.result.inserted, 1);
        const stored = await Question.findOne({ title: 'LRU Cache' }).lean();
        assert.equal(stored.provenance.sources[0].platform, 'reddit');

        const updated = { ...pipelineQuestion, provenance: { ...pipelineQuestion.provenance, reportCount: 2 } };
        const second = await api('POST', '/pipeline/sync-company', { token, body: { company: 'Amazon', questions: [updated, { title: 'broken' }] } });
        assert.equal(second.data.result.replaced, 1);
        assert.equal(second.data.result.failed, 1, 'an invalid record is reported, not fatal');
        const again = await Question.findOne({ title: 'LRU Cache' }).lean();
        assert.equal(String(again._id), String(stored._id), 'question id is preserved');
        assert.equal(again.provenance.reportCount, 2);
    } finally {
        await User.updateOne({ email: EMAIL }, { role: 'user' });
        await Question.deleteMany({ title: 'LRU Cache' });
    }
});

test('trends count distinct reports per topic and stats are computed, not hardcoded', async (t) => {
    if (skipIfNoDb(t)) return;
    const TopicReport = require('../models/TopicReport');
    const daysAgo = (n) => new Date(Date.now() - n * 24 * 60 * 60 * 1000);
    const report = (id, days, signals) => ({
        company: 'Amazon', postedAt: daysAgo(days), year: 2026, postTitle: `post ${id}`,
        sourceUrl: `https://www.reddit.com/r/developersIndia/comments/${id}/`, subreddit: 'developersIndia', signals
    });
    const graphs = { category: 'DSA', topic: 'Graphs', roundType: 'online_assessment', roundName: 'OA' };
    const pct = { category: 'Aptitude', topic: 'Percentages', roundType: 'online_assessment', roundName: 'OA' };
    await TopicReport.create([
        report('t1', 10, [graphs, graphs, pct]),   // duplicate signal in one post counts once
        report('t2', 40, [graphs]),
        report('t3', 900, [graphs])                // older than 24 months: ignored
    ]);
    try {
        const res = await api('GET', '/companies/amazon/trends');
        assert.equal(res.status, 200);
        assert.equal(res.data.totals.reports, 2);
        const g = res.data.topicsByCategory.DSA.find(x => x.topic === 'Graphs');
        assert.equal(g.reports, 2);
        assert.equal(g.share, 100);
        assert.equal(res.data.topicsByCategory.Aptitude[0].reports, 1);
        assert.equal(res.data.rounds[0].roundType, 'online_assessment');
        assert.equal(res.data.quarters.length >= 8, true);

        const stats = await api('GET', '/stats');
        assert.equal(stats.status, 200);
        assert.equal(stats.data.questions, await Question.countDocuments());
        assert.equal(stats.data.topicReports, 3);

        const empty = await api('GET', '/companies/zoho/roadmap');
        assert.equal(empty.status, 200, 'a company without reports still shows its rounds');
        assert.equal(empty.data.hasData, false);
        assert.ok(empty.data.rounds.length > 0);
        assert.ok(empty.data.rounds.every(r => r.description === 'No real reports placed in this round yet.'));
        assert.deepEqual(empty.data.company.topReportedTopics, []);

        // Round text comes from the real questions, not from hand-written claims
        const amazon = (await api('GET', '/companies/amazon/roadmap')).data;
        assert.equal('tier' in amazon.company, false);
        assert.equal('focusAreas' in amazon.company, false);
        for (const round of amazon.rounds) {
            assert.equal('focusPillars' in round, false);
            // Only pipeline questions are counted (and described) as real
            const real = round.questions.filter(q => q.dataOrigin === 'pipeline').length;
            const reported = round.reportedTopics.reduce((sum, t) => sum + t.count, 0);
            assert.ok(reported <= real, 'topic counts come from the round\'s own real questions');
            assert.match(round.description, real ? new RegExp(`^${real} real question`) : /^No real reports/);
            if (round.questionsCount > real) assert.match(round.description, /not taken from real posts\.$/);
        }
    } finally {
        await TopicReport.deleteMany({});
    }
});

test('tracker numbers are honest: no free points, goals capped by real questions, coverage not probability', async (t) => {
    if (skipIfNoDb(t)) return;
    // A brand-new verified user, so earlier tests' activity doesn't affect the numbers
    const email = 'tracker.tester@gmail.com';
    await User.create({ name: 'Tracker Tester', email, password: PASSWORD, isEmailVerified: true, targetCompany: 'Amazon' });
    const login = await api('POST', '/auth/login', { body: { email, password: PASSWORD } });
    const fresh = login.data.token;

    const before = (await api('GET', '/user/tracker', { token: fresh })).data.tracker;
    assert.equal(before.readinessScore, 0, 'no free points before any practice');

    // Amazon fixtures: Two Sum (DSA with test cases) + 2 aptitude MCQs = 3 gradable questions
    assert.equal(before.stats.targetCompanyGradable, 3);
    assert.equal(before.countdown.targetBenchmark, 3, 'countdown goal capped by real questions (not 25)');
    for (const pillar of Object.values(before.topicMastery)) {
        assert.ok(pillar.target <= pillar.available, 'pillar goal never exceeds available questions');
    }
    for (const round of before.roundClearance) {
        assert.equal('clearanceProbability' in round, false, 'no fake probability');
        assert.ok(round.coveragePercent >= 0 && round.coveragePercent <= 100);
    }
    assert.doesNotMatch(before.insights.strategicAdvice, /\d+%/, 'advice contains no invented percentages');

    // Practising both MCQs correctly moves the score; goals stay achievable
    const mcqs = await Question.find({ company: 'Amazon', category: 'Aptitude' });
    for (const q of mcqs) {
        await api('POST', '/user/quiz-attempt', { token: fresh, body: { questionId: q._id, selectedOption: q.correctOption } });
    }
    const after = (await api('GET', '/user/tracker', { token: fresh })).data.tracker;
    assert.ok(after.readinessScore > 0);
    assert.equal(after.topicMastery['Aptitude & Logical'].solved, 2);
    assert.equal(after.topicMastery['Aptitude & Logical'].isMastered, true, 'all available aptitude practised = goal reached');
    const r1 = after.roundClearance.find(r => r.roundNumber === 1);
    assert.equal(r1.practisedCount, 2);

    // The tracker and the roadmap describe each round identically (the tracker once loaded too few
    // fields and called real pipeline questions "not taken from real posts")
    const real = await Question.create({
        company: 'Amazon', title: 'Describe a project you are proud of', category: 'Interview',
        problemStatement: 'Walk me through a project you are proud of.',
        topic: 'Resume & Projects', roundType: 'hr', round: 'Bar Raiser', dataOrigin: 'pipeline',
        provenance: { sources: [{ platform: 'reddit', url: 'https://www.reddit.com/r/test/comments/tracker1/' }] }
    });
    try {
        const tracker = (await api('GET', '/user/tracker', { token: fresh })).data.tracker;
        const roadmap = (await api('GET', '/companies/amazon/roadmap')).data;
        for (const round of roadmap.rounds) {
            const fromTracker = tracker.roundClearance.find(r => r.roundNumber === round.roundNumber);
            assert.equal(fromTracker.description, round.description, `round ${round.roundNumber} description`);
        }
        const finalRound = tracker.roundClearance[tracker.roundClearance.length - 1];
        assert.match(finalRound.description, /^1 real question from 1 post\./);
    } finally {
        await Question.deleteOne({ _id: real._id });
    }
});

test('quiz attempts are graded by the server, not by the client', async (t) => {
    if (skipIfNoDb(t)) return;
    const q = await Question.findOne({ title: 'Percentages' });
    const res = await api('POST', '/user/quiz-attempt', {
        token,
        body: { questionId: q._id, selectedOption: 'C', isCorrect: true }
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.isCorrect, false);
    const user = await User.findOne({ email: EMAIL });
    assert.equal(user.quizAttempts.find(a => a.questionId.equals(q._id)).isCorrect, false);
});

test('mock test score counts every served question, not just submitted answers', async (t) => {
    if (skipIfNoDb(t)) return;
    const start = await api('POST', '/user/mock-test/start', { token, body: { company: 'amazon', roundNumber: 1 } });
    assert.equal(start.status, 200, JSON.stringify(start.data));
    const served = start.data.testSession.questions;
    assert.equal(served.length, 3);
    assert.ok(served.every(q => q.correctOption === undefined), 'answers must not be sent to the client');

    const aptitude = served.find(q => q.category === 'Aptitude');
    const submit = await api('POST', '/user/mock-test/submit', {
        token,
        body: { answers: { [aptitude._id]: { selectedOption: 'A' } } }
    });
    assert.equal(submit.status, 200, JSON.stringify(submit.data));
    assert.equal(submit.data.report.totalQuestions, 3);
    assert.equal(submit.data.report.correctCount, 1);
    assert.equal(submit.data.report.score, 33);

    const again = await api('POST', '/user/mock-test/submit', { token, body: { answers: {} } });
    assert.equal(again.status, 400, 'a finished session cannot be resubmitted');
});

test('mock tests grade only what can be checked; interview answers are self-reviewed, not keyword-scored', async (t) => {
    if (skipIfNoDb(t)) return;
    const fixtures = await Question.create([
        {
            company: 'Uber', title: 'Averages', category: 'Aptitude', difficulty: 'Easy', topic: 'Averages & Ages',
            problemStatement: 'Average of 2 and 4?', options: ['A) 3', 'B) 6'], correctOption: 'A'
        },
        { company: 'Uber', title: 'Tell me about a conflict', category: 'Interview', topic: 'HR & Behavioural', problemStatement: 'Describe a conflict in your team.' },
        { company: 'Uber', title: 'Ride matching', category: 'DSA', topic: 'Graphs', problemStatement: 'Match riders to drivers.' }
    ]);
    try {
        const start = await api('POST', '/user/mock-test/start', { token, body: { company: 'uber', isComprehensive: true } });
        assert.equal(start.status, 200, JSON.stringify(start.data));
        const served = Object.fromEntries(start.data.testSession.questions.map(q => [q.category, q]));
        assert.equal(served.Aptitude.autoGraded, true);
        assert.equal(served.Interview.autoGraded, false);
        assert.equal(served.Interview.answerGuide.label, 'STAR answer checklist');
        assert.equal(served.DSA.autoGraded, false, 'a DSA question without test cases cannot be graded');

        // The old grader passed any 25+ word answer containing "team" or "project"
        const buzzwords = 'team project situation task action result challenge implemented optimized '.repeat(3) + 'and many other unique words here today';
        const submit = await api('POST', '/user/mock-test/submit', {
            token,
            body: {
                answers: {
                    [served.Aptitude._id]: { selectedOption: 'A' },
                    [served.Interview._id]: { responseText: buzzwords },
                    [served.DSA._id]: { codeAnswer: 'def match(r, d):\n    return sorted(zip(r, d))', language: 'python', hasUserWrittenCode: true }
                }
            }
        });
        assert.equal(submit.status, 200, JSON.stringify(submit.data));
        const report = submit.data.report;
        assert.equal(report.gradedCount, 1);
        assert.equal(report.selfReviewCount, 2);
        assert.equal(report.correctCount, 1);
        assert.equal(report.score, 100, 'score covers graded questions only');
        assert.doesNotMatch(report.verdict, /probability|clearance/i, 'verdict makes no prediction about the real round');

        const diag = Object.fromEntries(report.questionDiagnostics.map(d => [d.category, d]));
        assert.equal(diag.Interview.graded, false);
        assert.equal(diag.Interview.isCorrect, null, 'buzzwords are neither rewarded nor punished');
        assert.equal(diag.Interview.userAnswer, buzzwords.trim(), 'the student sees their own answer to review');
        assert.ok(diag.Interview.answerGuide.points.length > 0);
        assert.equal(diag.DSA.isCorrect, null, 'missing test cases are not counted as a wrong answer');
    } finally {
        await Question.deleteMany({ _id: { $in: fixtures.map(q => q._id) } });
    }
});

test('mock tests honour "answer in any order" when grading code', async (t) => {
    if (skipIfNoDb(t)) return;
    // LeetCode's own Group Anagrams example; groups and the words inside them may come in any order
    const fixture = await Question.create({
        company: 'Uber', title: 'Cluster words by letters', category: 'DSA', difficulty: 'Medium', topic: 'Hashing',
        problemStatement: 'Group the anagrams together. You can return the answer in any order.',
        testCases: [{ input: 'strs = ["eat","tea","tan","ate","nat","bat"]', output: '[["bat"],["nat","tan"],["ate","eat","tea"]]', anyOrder: true }]
    });
    try {
        const start = await api('POST', '/user/mock-test/start', { token, body: { company: 'uber', isComprehensive: true } });
        assert.equal(start.status, 200, JSON.stringify(start.data));
        const served = start.data.testSession.questions.find(q => q.title === 'Cluster words by letters');
        assert.ok(served.testCases[0].anyOrder, 'the client receives the any-order flag for Run');

        const code = [
            'class Solution:',
            '    def groupAnagrams(self, strs):',
            '        groups = {}',
            '        for s in strs:',
            '            groups.setdefault("".join(sorted(s)), []).append(s)',
            '        return list(groups.values())'
        ].join('\n');
        const submit = await api('POST', '/user/mock-test/submit', {
            token,
            body: { answers: { [served._id]: { codeAnswer: code, language: 'python', hasUserWrittenCode: true } } }
        });
        assert.equal(submit.status, 200, JSON.stringify(submit.data));
        const diag = submit.data.report.questionDiagnostics.find(d => d.title === 'Cluster words by letters');
        assert.equal(diag.isCorrect, true, diag.userAnswer);
    } finally {
        await Question.deleteOne({ _id: fixture._id });
    }
});
