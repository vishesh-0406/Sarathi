const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { assessPost } = require('../transform/prefilter');
const { detectCompanies } = require('../lib/companies');
const { normalizeExtraction, mergeCandidates } = require('../transform/normalize');
const { monthWindows, collectPosts } = require('../extract/arcticShift');
const { EXTRACTION_SCHEMA } = require('../lib/extractionSchema');
const { validate } = require('../lib/validateSchema');

const catalog = require(path.join(__dirname, '..', '..', 'leetcode_cache.json'));

const post = (overrides = {}) => ({
    id: 'abc123',
    subreddit: 'developersIndia',
    title: 'Amazon SDE 1 Interview Experience | 2026',
    selftext: 'OA had two coding questions. First was two sum on an array, second was a tree question. '.repeat(5),
    createdAt: '2026-09-20T10:00:00.000Z',
    url: 'https://www.reddit.com/r/developersIndia/comments/abc123/',
    ...overrides
});

test('company detection avoids ambiguous abbreviations', () => {
    assert.deepEqual(detectCompanies('TCS NQT experience'), ['TCS']);
    assert.deepEqual(detectCompanies('Moved from AWS team'), []);
    assert.equal(detectCompanies('LTI Mindtree interview').includes('LTIMindtree'), true);
    assert.deepEqual(detectCompanies('Goldman Sachs superday'), []);
});

test('prefilter keeps experiences and drops noise', () => {
    assert.equal(assessPost(post()).keep, true);
    assert.equal(assessPost(post({ title: 'Amazon onboarding date?', selftext: 'When is joining? '.repeat(30) })).keep, false);
    assert.equal(assessPost(post({ title: 'Upcoming Google interview in 2 weeks - any tips?', selftext: 'I have a Google tree and array round coming up. '.repeat(15) })).keep, false);
    assert.equal(assessPost(post({ title: 'Amazon SDE 1 Prep Strategy', selftext: 'How should I study dynamic programming and trees? '.repeat(15) })).keep, false);
    assert.equal(assessPost(post({ selftext: '[removed]' })).keep, false);
    assert.equal(assessPost(post({ title: 'Interview at Initech', selftext: 'they asked a tree question '.repeat(20) })).keep, false);
});

test('extraction schema is strict JSON-schema compatible', () => {
    const walk = (node) => {
        if (node?.type === 'object') assert.equal(node.additionalProperties, false);
        for (const value of Object.values(node || {})) if (value && typeof value === 'object') walk(value);
    };
    walk(EXTRACTION_SCHEMA);
});

const extraction = {
    is_first_hand_interview_experience: true,
    company: 'Amazon',
    role: 'SDE 1',
    hiring_type: 'campus',
    year: 2026,
    confidence: 0.9,
    rounds: [{
        round_name: 'Online Assessment',
        round_type: 'online_assessment',
        questions: [
            { short_title: 'Two Sum', text: 'Find two indices that add up to target.', category: 'DSA', topic: 'Arrays', difficulty: 'Easy', detail_level: 'summary', leetcode_title_guess: 'Two Sum' },
            { short_title: 'Some tree question', text: 'A tree question.', category: 'DSA', topic: 'Trees', difficulty: 'Unknown', detail_level: 'mention', leetcode_title_guess: null },
            { short_title: 'Train crossing a pole', text: 'A 150 m train crosses a pole in 10 seconds. Find its speed in km/h.', category: 'Aptitude', topic: 'Time, Speed & Distance', difficulty: 'Easy', detail_level: 'full_statement', leetcode_title_guess: null },
            { short_title: 'Explain ACID', text: 'Explain the ACID properties of a database transaction.', category: 'Interview', topic: 'DBMS & SQL Theory', difficulty: 'Easy', detail_level: 'full_statement', leetcode_title_guess: null }
        ],
        topics_mentioned: [{ category: 'Aptitude', topic: 'Percentages' }]
    }]
};

test('extraction validator accepts the fixture and rejects invented fields or topics', () => {
    assert.deepEqual(validate(EXTRACTION_SCHEMA, extraction), []);
    const bad = JSON.parse(JSON.stringify(extraction));
    bad.rounds[0].questions[0].topic = 'Made Up Topic';
    bad.rounds[0].questions[0].options = ['A) 1'];
    const errors = validate(EXTRACTION_SCHEMA, bad);
    assert.equal(errors.length, 2, errors.join(' | '));
    assert.equal(validate(EXTRACTION_SCHEMA, { ...extraction, company: 'Initech' }).length, 1);
    assert.deepEqual(validate(EXTRACTION_SCHEMA, { ...extraction, year: null, role: null }), []);
});

test('normalize: real questions keep their source link; vague mentions become topic signals', async () => {
    const { questions, topicReport, skipped } = await normalizeExtraction(post(), extraction, { catalog, model: 'claude-code-session', offline: true });
    assert.equal(questions.length, 3);
    assert.deepEqual(skipped, ['mention kept as topic signal']);

    const twoSum = questions.find(c => c.question.category === 'DSA').question;
    assert.equal(twoSum.title, 'Two Sum');
    assert.equal(twoSum.matchedProblems[0].slug, 'two-sum');
    assert.equal(twoSum.dataOrigin, 'pipeline');
    assert.equal(twoSum.sourceUrl, 'https://www.reddit.com/r/developersIndia/comments/abc123/');
    assert.equal(twoSum.provenance.sources[0].platform, 'reddit');
    assert.equal(twoSum.year, 2026);

    const aptitude = questions.find(c => c.question.category === 'Aptitude').question;
    assert.deepEqual(aptitude.options, [], 'no invented options');
    assert.equal(aptitude.correctOption, undefined);
    assert.equal(aptitude.topic, 'Time, Speed & Distance');

    const acid = questions.find(c => c.question.category === 'Interview').question;
    assert.equal(acid.isNovel, false);

    assert.equal(topicReport.kind, 'topics');
    assert.equal(topicReport.report.sourceUrl, post().url);
    const topics = topicReport.report.signals.map(s => `${s.category}:${s.topic}`).sort();
    assert.deepEqual(topics, ['Aptitude:Percentages', 'Aptitude:Time, Speed & Distance', 'DSA:Arrays', 'DSA:Trees', 'Interview:DBMS & SQL Theory']);
});

test('non-experiences, unsupported companies and low confidence produce nothing', async () => {
    for (const patch of [{ is_first_hand_interview_experience: false }, { company: 'Other' }, { confidence: 0.2 }]) {
        const { questions, topicReport } = await normalizeExtraction(post(), { ...extraction, ...patch }, { catalog, offline: true });
        assert.equal(questions.length, 0);
        assert.equal(topicReport, null);
    }
});

test('duplicates from different posts merge and count reports', async () => {
    const a = await normalizeExtraction(post(), extraction, { catalog, offline: true });
    const b = await normalizeExtraction(post({ id: 'zzz', url: 'https://www.reddit.com/r/leetcode/comments/zzz/' }), extraction, { catalog, offline: true });
    const { candidates, added, merged } = mergeCandidates([], [...a.questions, a.topicReport, ...b.questions, b.topicReport]);
    assert.equal(added, 5, 'three questions + two per-post topic reports');
    assert.equal(merged, 3);
    const twoSum = candidates.find(c => c.kind === 'question' && c.question.title === 'Two Sum').question;
    assert.equal(twoSum.provenance.reportCount, 2);
    assert.equal(twoSum.provenance.sources.length, 2);
});

test('month windows split a range on calendar months', () => {
    const windows = [...monthWindows(new Date('2026-07-15'), new Date('2026-09-02'))].map(([a, b]) => [a.toISOString().slice(0, 10), b.toISOString().slice(0, 10)]);
    assert.deepEqual(windows, [['2026-07-15', '2026-08-01'], ['2026-08-01', '2026-09-01'], ['2026-09-01', '2026-09-02']]);
});

test('collector resumes from a saved cursor and stops at a failing page instead of skipping it', async () => {
    const config = require('../config');
    const saved = { delay: config.arcticShift.delayMs, retries: config.arcticShift.maxRetries };
    config.arcticShift.delayMs = 0;
    config.arcticShift.maxRetries = 0;
    const requestedAfter = [];
    let call = 0;
    const fakeFetch = async (url) => {
        requestedAfter.push(new URL(url).searchParams.get('after'));
        call++;
        if (call === 2) return { ok: false, status: 422, headers: new Map(), json: async () => ({ error: 'Timeout' }) };
        const data = Array.from({ length: 100 }, (_, i) => ({
            id: `p${call}-${i}`, subreddit: 'leetcode', title: 'Google interview', selftext: 'x', created_utc: 1790000000 + i
        }));
        return { ok: true, status: 200, headers: new Map(), json: async () => ({ data }) };
    };
    const pages = [];
    try {
        const { posts, gaps } = await collectPosts({
            subreddits: ['leetcode'],
            since: new Date('2026-09-01'),
            until: new Date('2026-11-01'),
            startAfter: { leetcode: '2026-09-15T00:00:00.000Z' },
            onPage: (p) => pages.push(p),
            fetchImpl: fakeFetch
        });
        assert.equal(requestedAfter[0], '2026-09-15T00:00:00.000Z', 'starts from the saved cursor');
        assert.equal(pages.length, 1);
        assert.equal(pages[0].posts.length, 100);
        assert.equal(pages[0].cursor, new Date((1790000000 + 99 + 1) * 1000).toISOString());
        assert.equal(gaps.length, 1);
        assert.equal(call, 2, 'no later windows are fetched after a failure');
        assert.equal(posts.length, 100);
    } finally {
        config.arcticShift.delayMs = saved.delay;
        config.arcticShift.maxRetries = saved.retries;
    }
});

test('collector pages through results and never stores author names', async () => {
    const calls = [];
    const fakeFetch = async (url) => {
        calls.push(url);
        const params = new URL(url).searchParams;
        assert.equal(params.get('fields').includes('author'), false);
        assert.equal(params.get('title'), null, 'no server-side text search');
        const data = calls.length > 1 ? [] : [
            { id: 'p1', subreddit: 'developersIndia', title: 'TCS interview', selftext: 'x', created_utc: 1790000000, author: 'someone' },
            { id: 'p2', subreddit: 'developersIndia', title: 'Best laptop under 50k?', selftext: 'x', created_utc: 1790000100 }
        ];
        return { ok: true, status: 200, headers: new Map(), json: async () => ({ data }) };
    };
    const config = require('../config');
    const originalDelay = config.arcticShift.delayMs;
    config.arcticShift.delayMs = 0;
    try {
        const { posts, gaps, scanned } = await collectPosts({ subreddits: ['developersIndia'], since: new Date('2026-09-01'), until: new Date('2026-09-10'), fetchImpl: fakeFetch });
        assert.equal(scanned, 2);
        assert.equal(gaps.length, 0);
        assert.equal(posts.length, 1, 'only relevant titles are kept');
        assert.equal(posts[0].author, undefined);
        assert.equal(posts[0].url, 'https://www.reddit.com/r/developersIndia/comments/p1/');
        assert.equal(calls.length, 2, 'one page of data, then an empty page ends the window');
    } finally {
        config.arcticShift.delayMs = originalDelay;
    }
});

test('autoReviewCandidates approves unique high-confidence items and drops duplicates/noise', () => {
    const { autoReviewCandidates } = require('../review');
    const makeQ = (id, overrides = {}) => ({
        candidateId: id,
        kind: 'question',
        status: 'pending',
        question: {
            company: 'Amazon',
            title: 'Two Sum',
            problemStatement: 'Given an array of integers and a target, return indices of two numbers that add up to target.',
            category: 'DSA',
            topic: 'Arrays',
            sourceUrl: 'https://www.reddit.com/r/developersIndia/comments/p1/',
            matchedProblems: [{ slug: 'two-sum', problemName: '1. Two Sum' }],
            provenance: { confidence: 0.9, detailLevel: 'summary' },
            ...overrides
        }
    });
    const list = [
        makeQ('q1'),
        makeQ('q2', { title: '2Sum Variant', problemStatement: 'Find two elements summing to target in an array of integers.' }), // same slug -> duplicate
        makeQ('q3', { title: 'Low conf', matchedProblems: [], provenance: { confidence: 0.4, detailLevel: 'summary' } }),
        makeQ('q4', { title: 'Project deep dive 1', category: 'Interview', topic: 'Resume & Projects', matchedProblems: [], problemStatement: 'Walk me through your main backend project architecture and scaling decisions.' }),
        makeQ('q5', { title: 'Project deep dive 2', category: 'Interview', topic: 'Resume & Projects', matchedProblems: [], problemStatement: 'Describe another project you built end to end and its challenges.' }),
        { candidateId: 't1', kind: 'topics', status: 'pending', report: { company: 'Amazon', sourceUrl: 'https://www.reddit.com/r/developersIndia/comments/p1/', signals: [{ category: 'DSA', topic: 'Arrays' }] } }
    ];
    const { stats } = autoReviewCandidates(list);
    assert.equal(list.find(c => c.candidateId === 'q1').status, 'approved');
    assert.equal(list.find(c => c.candidateId === 'q2').status, 'rejected');
    assert.equal(list.find(c => c.candidateId === 'q3').status, 'rejected');
    assert.equal(list.find(c => c.candidateId === 'q4').status, 'approved');
    assert.equal(list.find(c => c.candidateId === 'q5').status, 'rejected');
    assert.equal(list.find(c => c.candidateId === 't1').status, 'approved');
    assert.equal(stats.approved, 3);
    assert.equal(stats.rejected, 3);
});
