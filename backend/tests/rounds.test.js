process.env.JWT_SECRET = process.env.JWT_SECRET || 'rounds-test-secret-at-least-16-chars';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const COMPANY_ROUNDS_CONFIG = require('../config/companyRoundsConfig');
const { assignRound, partitionByRound, ROUND_TYPES } = require('../services/roundAssignment');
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
