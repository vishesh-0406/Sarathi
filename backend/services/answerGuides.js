/**
 * General answer checklists for questions Sarathi cannot grade automatically: interview
 * questions (the pipeline stores no model answers) and DSA questions without verified test cases.
 *
 * These are general interview-practice guides chosen by the question's topic. They are not
 * company-specific and not the "correct answer"; the student compares their own answer to them.
 */

const GUIDES = {
    behavioural: {
        label: 'STAR answer checklist',
        points: [
            'Situation: one or two sentences of context',
            'Task: what you were responsible for',
            'Action: what you did yourself (say "I", not only "we")',
            'Result: the outcome, with a number or a concrete change if you have one',
            'What you learned or would do differently'
        ]
    },
    project: {
        label: 'Project walkthrough checklist',
        points: [
            'The problem the project solves and who uses it',
            'Your own part, separate from the team\'s',
            'Key technical choices and why you made them',
            'One hard bug or trade-off and how you handled it',
            'What you would improve next'
        ]
    },
    concept: {
        label: 'Concept answer checklist',
        points: [
            'A short, correct definition in your own words',
            'A small example (code, query or real-world case)',
            'When to use it, and when not to',
            'A related concept it is often compared with, and the difference',
            'A likely follow-up question and your answer to it'
        ]
    },
    design: {
        label: 'Design answer checklist',
        points: [
            'Requirements and scale you assumed, stated up front',
            'Main components and how data flows between them',
            'Data model or key APIs',
            'Bottlenecks and how you would scale them',
            'Trade-offs you chose and the alternatives'
        ]
    },
    puzzle: {
        label: 'Puzzle / estimate checklist',
        points: [
            'Assumptions stated clearly',
            'Step-by-step reasoning the interviewer can follow',
            'A final answer, not only the method',
            'A quick sanity check of the result'
        ]
    },
    general: {
        label: 'Answer checklist',
        points: [
            'Answers the exact question that was asked',
            'Gives a concrete example',
            'Clear structure: main point first, then details',
            'Short enough to say in one to two minutes'
        ]
    },
    code: {
        label: 'Self-review checklist (no verified test cases for this question)',
        points: [
            'Approach explained before coding, starting from brute force',
            'Edge cases handled: empty input, one element, duplicates, large values',
            'Time and space complexity stated',
            'Dry-run on a small example of your own',
            'Run it in the IDE with your own inputs'
        ]
    }
};

const TOPIC_GUIDE = {
    'HR & Behavioural': 'behavioural',
    'Resume & Projects': 'project',
    OOP: 'concept',
    'DBMS & SQL Theory': 'concept',
    'Operating Systems': 'concept',
    'Computer Networks': 'concept',
    'Language Fundamentals': 'concept',
    'System Design': 'design',
    'Puzzles & Guesstimates': 'puzzle'
};

// Guide for a question that is not graded automatically: { label, points }
function answerGuideFor(question) {
    if (question.category === 'DSA') return GUIDES.code;
    return GUIDES[TOPIC_GUIDE[question.topic]] || GUIDES.general;
}

module.exports = { answerGuideFor };
