/**
 * Fixed topic list used by the data pipeline (data/pipeline/lib/extractionSchema.js).
 * Every reviewed question carries exactly one of these in its `topic` field, so the
 * frontend can filter on exact matches and company trends stay countable.
 */
export const DSA_TOPICS = [
    'Arrays', 'Strings', 'Hashing', 'Two Pointers & Sliding Window', 'Linked List', 'Stack & Queue',
    'Trees', 'Binary Search', 'Graphs', 'Heap & Priority Queue', 'Dynamic Programming', 'Greedy',
    'Recursion & Backtracking', 'Math & Bit Manipulation', 'Sorting', 'Matrix', 'Design (LRU, etc.)', 'SQL Queries'
];

export const INTERVIEW_TOPICS = [
    'HR & Behavioural', 'Resume & Projects', 'OOP', 'DBMS & SQL Theory', 'Operating Systems',
    'Computer Networks', 'System Design', 'Language Fundamentals', 'Puzzles & Guesstimates', 'Domain & Other'
];

/** Aptitude topics grouped into the three sections most tests use. */
export const APTITUDE_TOPIC_GROUPS = [
    {
        key: 'Quantitative',
        label: 'Quantitative Aptitude',
        topics: [
            'Percentages', 'Profit & Loss', 'Ratio & Proportion', 'Time & Work', 'Time, Speed & Distance',
            'Interest (SI & CI)', 'Averages & Ages', 'Number System', 'Permutation & Probability',
            'Mensuration & Geometry', 'Data Interpretation'
        ]
    },
    {
        key: 'Logical',
        label: 'Logical Reasoning',
        topics: [
            'Number & Letter Series', 'Coding-Decoding', 'Blood Relations', 'Seating Arrangement', 'Syllogism',
            'Direction Sense', 'Logical Puzzles', 'Pseudocode & Output Prediction'
        ]
    },
    {
        key: 'Verbal',
        label: 'Verbal Ability',
        topics: ['Reading Comprehension', 'Grammar & Sentence Correction', 'Vocabulary', 'Essay & Communication']
    }
];

export const APTITUDE_TOPICS = APTITUDE_TOPIC_GROUPS.flatMap(g => g.topics);

/** Friendly names for the trends endpoint's roundType values. */
export const ROUND_TYPE_LABELS = {
    online_assessment: 'Online assessment',
    technical: 'Technical interview',
    managerial: 'Managerial interview',
    hr: 'HR interview',
    group_discussion: 'Group discussion',
    other: 'Other rounds'
};

/** Friendly names for provenance.hiringType ('unknown' is intentionally omitted). */
export const HIRING_TYPE_LABELS = {
    campus: 'Campus',
    off_campus: 'Off-campus',
    internship: 'Internship',
    experienced: 'Experienced hire'
};
