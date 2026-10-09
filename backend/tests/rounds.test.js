process.env.JWT_SECRET = process.env.JWT_SECRET || 'rounds-test-secret-at-least-16-chars';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const COMPANY_ROUNDS_CONFIG = require('../config/companyRoundsConfig');
const { assignRound, partitionByRound, ROUND_TYPES } = require('../services/roundAssignment');
const { summariseRound } = require('../services/roundSummary');
const { TOPICS } = require(path.join(__dirname, '..', '..', 'data', 'pipeline', 'lib', 'extractionSchema'));

const amazon = COMPANY_ROUNDS_CONFIG.Amazon.rounds;
const google = COMPANY_ROUNDS_CONFIG.Google.rounds;

test('every round declares valid round types, categories and topics', () => {
    const allTopics = new Set(Object.values(TOPICS).flat());
    for (const [company, cfg] of Object.entries(COMPANY_ROUNDS_CONFIG)) {
        for (const round of cfg.rounds) {
            const where = `${company} round ${round.roundNumber}`;
            assert.ok(Array.isArray(round.accepts?.roundTypes) && round.accepts.roundTypes.length, `${where}: roundTypes`);
            round.accepts.roundTypes.forEach(t => assert.ok(ROUND_TYPES.includes(t), `${where}: unknown round type ${t}`));
            (round.accepts.categories || []).forEach(c => assert.ok(['DSA', 'Aptitude', 'Interview'].includes(c), `${where}: ${c}`));
            (round.accepts.topics || []).forEach(t => assert.ok(allTopics.has(t), `${where}: topic "${t}" is not in the pipeline topic list`));
            assert.equal(typeof round.filter, 'undefined', `${where}: old filter function left behind`);
        }
    }
});

test('questions follow the round the post reported, not their difficulty', () => {
    // From the real Amazon post: an Easy DSA question asked in the technical round
    assert.equal(assignRound({ category: 'DSA', topic: 'Trees', difficulty: 'Easy', roundType: 'technical' }, amazon), 2);
    // An online-assessment item belongs to the OA round, even if it is an "Interview" category item
    assert.equal(assignRound({ category: 'Interview', topic: 'Domain & Other', roundType: 'online_assessment' }, amazon), 1);
    // Bar Raiser behavioural questions go to the final round
    assert.equal(assignRound({ category: 'Interview', topic: 'HR & Behavioural', roundType: 'other' }, amazon), 4);
    // A heavier topic in a technical round goes to the second technical round
    assert.equal(assignRound({ category: 'DSA', topic: 'Heap & Priority Queue', roundType: 'technical' }, amazon), 3);
});

test('companies with several technical rounds split them by topic', () => {
    assert.equal(assignRound({ category: 'DSA', topic: 'Arrays', roundType: 'technical' }, google), 2);
    assert.equal(assignRound({ category: 'DSA', topic: 'Graphs', roundType: 'technical' }, google), 3);
    assert.equal(assignRound({ category: 'DSA', topic: 'Dynamic Programming', roundType: 'technical' }, google), 4);
    assert.equal(assignRound({ category: 'Interview', topic: 'HR & Behavioural', roundType: 'hr' }, google), 5);
});

test('category restrictions route assessments correctly at service companies', () => {
    const tcs = COMPANY_ROUNDS_CONFIG.TCS.rounds;
    assert.equal(assignRound({ category: 'Aptitude', topic: 'Time & Work', roundType: 'online_assessment' }, tcs), 1);
    assert.equal(assignRound({ category: 'DSA', topic: 'Arrays', roundType: 'online_assessment' }, tcs), 2);
    assert.equal(assignRound({ category: 'Interview', topic: 'OOP', roundType: 'technical' }, tcs), 3);
});

test('older records without roundType are placed from their round name', () => {
    assert.equal(assignRound({ category: 'DSA', topic: 'Arrays', round: 'Online Assessment' }, amazon), 1);
    assert.equal(assignRound({ category: 'Interview', topic: 'HR & Behavioural', round: 'HR Round' }, amazon), 4);
});

test('partition puts every question in exactly one round', () => {
    const questions = [
        { category: 'DSA', topic: 'Trees', roundType: 'technical' },
        { category: 'Aptitude', topic: 'Percentages', roundType: 'online_assessment' },
        { category: 'Interview', topic: 'HR & Behavioural', roundType: 'hr' }
    ];
    const groups = partitionByRound(questions, amazon);
    assert.deepEqual(Object.keys(groups).map(Number), [1, 2, 3, 4]);
    assert.equal(Object.values(groups).flat().length, questions.length);
});

test('round config holds structure only, no hand-written claims about companies', () => {
    const allowed = new Set(['roundNumber', 'id', 'name', 'accepts']);
    for (const [company, cfg] of Object.entries(COMPANY_ROUNDS_CONFIG)) {
        assert.deepEqual(Object.keys(cfg), ['rounds'], `${company}: only rounds expected`);
        for (const round of cfg.rounds) {
            Object.keys(round).forEach(k => assert.ok(allowed.has(k), `${company} round ${round.roundNumber}: unexpected field "${k}"`));
            assert.match(round.name, /^Round \d+: /);
        }
    }
});

test('round summaries describe only the real questions placed in the round', () => {
    const post = (n) => ({ url: `https://www.reddit.com/r/test/comments/${n}/` });
    const questions = [
        { dataOrigin: 'pipeline', topic: 'Trees', round: 'Technical Round 1', provenance: { sources: [post('a'), post('b')] } },
        { dataOrigin: 'pipeline', topic: 'Trees', round: 'Technical Round 1', provenance: { sources: [post('a')] } },
        { dataOrigin: 'pipeline', topic: 'Arrays', round: 'Coding interview', sourceUrl: 'https://www.reddit.com/r/test/comments/c/' }
    ];
    const summary = summariseRound(amazon[1], questions, amazon);
    assert.equal(summary.postCount, 3);
    assert.equal(summary.description, '3 real questions from 3 posts. Posts called the round: "Technical Round 1", "Coding interview".');
    assert.deepEqual(summary.reportedTopics, [{ topic: 'Trees', count: 2 }, { topic: 'Arrays', count: 1 }]);
    // The general technical round says which topics are grouped in the later technical round
    assert.match(summary.placementRule, /technical interviews \(some topics are grouped in Round 3 instead\)\.$/);

    const empty = summariseRound(amazon[0], [], amazon);
    assert.equal(empty.description, 'No real reports placed in this round yet.');
    assert.deepEqual(empty.reportedTopics, []);

    const tcsAptitude = summariseRound(COMPANY_ROUNDS_CONFIG.TCS.rounds[0], [], COMPANY_ROUNDS_CONFIG.TCS.rounds);
    assert.equal(tcsAptitude.placementRule, 'Holds aptitude and interview (HR, projects, core CS) questions that posts reported from online assessments.');
});

test('the schema default topic "General" is never shown as a reported topic', () => {
    const questions = [{ topic: 'General' }, { topic: 'General' }, { topic: 'Arrays' }].map(q => ({ ...q, dataOrigin: 'pipeline' }));
    assert.deepEqual(summariseRound(amazon[1], questions, amazon).reportedTopics, [{ topic: 'Arrays', count: 1 }]);
});

test('questions that did not come through the pipeline are never called real', () => {
    const questions = [
        { dataOrigin: 'curated', topic: 'Arrays', round: 'Amazon SDE-1 OA', sourceUrl: 'https://example.com/a' },
        { topic: 'Trees', round: 'Amazon SDE-1 OA' }
    ];
    const summary = summariseRound(amazon[0], questions, amazon);
    assert.equal(summary.description, 'No real reports placed in this round yet. Also holds 2 questions not taken from real posts.');
    assert.deepEqual(summary.reportedTopics, []);
    assert.equal(summary.postCount, 0);
});
