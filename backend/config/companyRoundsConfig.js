/**
 * Round layout per company: a general template for organising practice, NOT an official or
 * verified hiring process. Companies change their process by year, role and campus.
 *
 * Only the structure lives here:
 * - name: a neutral label for the kind of round
 * - accepts: which real questions are placed in the round (see services/roundAssignment.js)
 *
 * Everything shown about a round's content (description, topics, how many posts) is computed
 * from the real reported questions by services/roundSummary.js, so nothing here is a claim
 * about what a company asks.
 */

const COMPANY_ROUNDS_CONFIG = {
    // PRODUCT COMPANIES

    Google: {
        rounds: [
            {
                roundNumber: 1,
                id: 'google-r1-goc-phone',
                name: 'Round 1: Online Assessment / Phone Screen',
                accepts: { roundTypes: ['online_assessment'] }
            },
            {
                roundNumber: 2,
                id: 'google-r2-onsite-foundations',
                name: 'Round 2: Technical Interview 1',
                accepts: { roundTypes: ['technical'] }
            },
            {
                roundNumber: 3,
                id: 'google-r3-onsite-trees-tries',
                name: 'Round 3: Technical Interview 2',
                accepts: { roundTypes: ['technical'], topics: ['Trees', 'Graphs', 'Heap & Priority Queue'] }
            },
            {
                roundNumber: 4,
                id: 'google-r4-onsite-dp-scale',
                name: 'Round 4: Technical Interview 3',
                accepts: { roundTypes: ['technical'], topics: ['Dynamic Programming', 'Greedy', 'Design (LRU, etc.)', 'Matrix', 'System Design'] }
            },
            {
                roundNumber: 5,
                id: 'google-r5-googleyness-leadership',
                name: 'Round 5: Behavioural / Leadership Interview',
                accepts: { roundTypes: ['hr', 'managerial', 'group_discussion', 'other'] }
            }
        ]
    },

    Amazon: {
        rounds: [
            {
                roundNumber: 1,
                id: 'amazon-r1-oa',
                name: 'Round 1: Online Assessment',
                accepts: { roundTypes: ['online_assessment'] }
            },
            {
                roundNumber: 2,
                id: 'amazon-r2-tech-1',
                name: 'Round 2: Technical Interview 1',
                accepts: { roundTypes: ['technical'] }
            },
            {
                roundNumber: 3,
                id: 'amazon-r3-tech-2',
                name: 'Round 3: Technical Interview 2',
                accepts: { roundTypes: ['technical'], topics: ['Graphs', 'Dynamic Programming', 'Heap & Priority Queue', 'Design (LRU, etc.)', 'System Design', 'Greedy'] }
            },
            {
                roundNumber: 4,
                id: 'amazon-r4-bar-raiser',
                name: 'Round 4: Behavioural / Bar Raiser Interview',
                accepts: { roundTypes: ['hr', 'managerial', 'group_discussion', 'other'] }
            }
        ]
    },

    Microsoft: {
        rounds: [
            {
                roundNumber: 1,
                id: 'microsoft-r1-codility-oa',
                name: 'Round 1: Online Assessment',
                accepts: { roundTypes: ['online_assessment'] }
            },
            {
                roundNumber: 2,
                id: 'microsoft-r2-tech-1',
                name: 'Round 2: Technical Interview 1',
                accepts: { roundTypes: ['technical'] }
            },
            {
                roundNumber: 3,
                id: 'microsoft-r3-tech-2',
                name: 'Round 3: Technical Interview 2',
                accepts: { roundTypes: ['technical'], topics: ['Graphs', 'Dynamic Programming', 'Heap & Priority Queue', 'Design (LRU, etc.)', 'System Design', 'Greedy'] }
            },
            {
                roundNumber: 4,
                id: 'microsoft-r4-as-appropriate',
                name: 'Round 4: Managerial / Behavioural Interview',
                accepts: { roundTypes: ['hr', 'managerial', 'group_discussion', 'other'] }
            }
        ]
    },

    Uber: {
        rounds: [
            {
                roundNumber: 1,
                id: 'uber-r1-analytical-screen',
                name: 'Round 1: Online Assessment',
                accepts: { roundTypes: ['online_assessment'] }
            },
            {
                roundNumber: 2,
                id: 'uber-r2-coderpad-screen',
                name: 'Round 2: Technical Interview 1',
                accepts: { roundTypes: ['technical'] }
            },
            {
                roundNumber: 3,
                id: 'uber-r3-distributed-onsite',
                name: 'Round 3: Technical Interview 2',
                accepts: { roundTypes: ['technical'], topics: ['Graphs', 'Dynamic Programming', 'Heap & Priority Queue', 'Design (LRU, etc.)', 'System Design', 'Greedy'] }
            },
            {
                roundNumber: 4,
                id: 'uber-r4-bar-raiser',
                name: 'Round 4: Behavioural / Leadership Interview',
                accepts: { roundTypes: ['hr', 'managerial', 'group_discussion', 'other'] }
            }
        ]
    },

    // SERVICE AND CONSULTING COMPANIES

    TCS: {
        rounds: [
            {
                roundNumber: 1,
                id: 'tcs-r1-nqt-cognitive',
                name: 'Round 1: Online Test: Aptitude',
                accepts: { roundTypes: ['online_assessment'], categories: ['Aptitude', 'Interview'] }
            },
            {
                roundNumber: 2,
                id: 'tcs-r2-nqt-coding',
                name: 'Round 2: Online Test: Coding',
                accepts: { roundTypes: ['online_assessment'], categories: ['DSA'] }
            },
            {
                roundNumber: 3,
                id: 'tcs-r3-tr-mr-hr',
                name: 'Round 3: Technical + Managerial + HR Interview',
                accepts: { roundTypes: ['technical', 'hr', 'managerial', 'group_discussion', 'other'] }
            }
        ]
    },

    Infosys: {
        rounds: [
            {
                roundNumber: 1,
                id: 'infosys-r1-certification-oa',
                name: 'Round 1: Online Assessment',
                accepts: { roundTypes: ['online_assessment'] }
            },
            {
                roundNumber: 2,
                id: 'infosys-r2-specialist-coding',
                name: 'Round 2: Technical Interview',
                accepts: { roundTypes: ['technical'] }
            },
            {
                roundNumber: 3,
                id: 'infosys-r3-behavioral-hr',
                name: 'Round 3: HR Interview',
                accepts: { roundTypes: ['hr', 'managerial', 'group_discussion', 'other'] }
            }
        ]
    },

    Cognizant: {
        rounds: [
            {
                roundNumber: 1,
                id: 'cognizant-r1-genc-assessment',
                name: 'Round 1: Online Assessment',
                accepts: { roundTypes: ['online_assessment'] }
            },
            {
                roundNumber: 2,
                id: 'cognizant-r2-technical-interview',
                name: 'Round 2: Technical Interview',
                accepts: { roundTypes: ['technical'] }
            },
            {
                roundNumber: 3,
                id: 'cognizant-r3-hr-discussion',
                name: 'Round 3: HR Interview',
                accepts: { roundTypes: ['hr', 'managerial', 'group_discussion', 'other'] }
            }
        ]
    },

    Capgemini: {
        rounds: [
            {
                roundNumber: 1,
                id: 'capgemini-r1-pseudocode-cognitive',
                name: 'Round 1: Online Assessment: Aptitude',
                accepts: { roundTypes: ['online_assessment'], categories: ['Aptitude'] }
            },
            {
                roundNumber: 2,
                id: 'capgemini-r2-exceller-coding',
                name: 'Round 2: Online Assessment: Coding',
                accepts: { roundTypes: ['online_assessment'], categories: ['DSA', 'Interview'] }
            },
            {
                roundNumber: 3,
                id: 'capgemini-r3-technical-hr',
                name: 'Round 3: Technical + HR Interview',
                accepts: { roundTypes: ['technical', 'hr', 'managerial', 'group_discussion', 'other'] }
            }
        ]
    },

    LTIMindtree: {
        rounds: [
            {
                roundNumber: 1,
                id: 'lti-r1-ignition-aptitude',
                name: 'Round 1: Online Assessment: Aptitude',
                accepts: { roundTypes: ['online_assessment'], categories: ['Aptitude', 'Interview'] }
            },
            {
                roundNumber: 2,
                id: 'lti-r2-ignition-coding',
                name: 'Round 2: Online Assessment: Coding',
                accepts: { roundTypes: ['online_assessment'], categories: ['DSA'] }
            },
            {
                roundNumber: 3,
                id: 'lti-r3-tech-architecture-hr',
                name: 'Round 3: Technical + HR Interview',
                accepts: { roundTypes: ['technical', 'hr', 'managerial', 'group_discussion', 'other'] }
            }
        ]
    }
};

module.exports = COMPANY_ROUNDS_CONFIG;
