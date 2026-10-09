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

    Zoho: {
        rounds: [
            {
                roundNumber: 1,
                id: 'zoho-r1-aptitude-c',
                name: 'Round 1: Aptitude Test',
                accepts: { roundTypes: ['online_assessment'], categories: ['Aptitude'] }
            },
            {
                roundNumber: 2,
                id: 'zoho-r2-basic-programming',
                name: 'Round 2: Programming Round',
                accepts: { roundTypes: ['online_assessment', 'technical'], categories: ['DSA'] }
            },
            {
                roundNumber: 3,
                id: 'zoho-r3-machine-coding',
                name: 'Round 3: Advanced Programming Round',
                accepts: { roundTypes: ['technical', 'other'], categories: ['DSA'], topics: ['Design (LRU, etc.)', 'Matrix', 'Graphs', 'Dynamic Programming'] }
            },
            {
                roundNumber: 4,
                id: 'zoho-r4-tech-interview',
                name: 'Round 4: Technical Interview',
                accepts: { roundTypes: ['technical'], categories: ['Interview'] }
            },
            {
                roundNumber: 5,
                id: 'zoho-r5-hr-culture',
                name: 'Round 5: HR Interview',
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

    Adobe: {
        rounds: [
            {
                roundNumber: 1,
                id: 'adobe-r1-campus-oa',
                name: 'Round 1: Online Assessment',
                accepts: { roundTypes: ['online_assessment'] }
            },
            {
                roundNumber: 2,
                id: 'adobe-r2-tech-1',
                name: 'Round 2: Technical Interview 1',
                accepts: { roundTypes: ['technical'] }
            },
            {
                roundNumber: 3,
                id: 'adobe-r3-tech-2',
                name: 'Round 3: Technical Interview 2',
                accepts: { roundTypes: ['technical'], topics: ['Graphs', 'Dynamic Programming', 'Heap & Priority Queue', 'Design (LRU, etc.)', 'System Design', 'Greedy'] }
            },
            {
                roundNumber: 4,
                id: 'adobe-r4-director-culture',
                name: 'Round 4: Managerial / HR Interview',
                accepts: { roundTypes: ['hr', 'managerial', 'group_discussion', 'other'] }
            }
        ]
    },

    Oracle: {
        rounds: [
            {
                roundNumber: 1,
                id: 'oracle-r1-tech-assessment',
                name: 'Round 1: Online Assessment',
                accepts: { roundTypes: ['online_assessment'] }
            },
            {
                roundNumber: 2,
                id: 'oracle-r2-tech-1',
                name: 'Round 2: Technical Interview (DSA)',
                accepts: { roundTypes: ['technical'] }
            },
            {
                roundNumber: 3,
                id: 'oracle-r3-core-systems',
                name: 'Round 3: Technical Interview (Core CS)',
                accepts: { roundTypes: ['technical'], topics: ['Operating Systems', 'DBMS & SQL Theory', 'Computer Networks', 'System Design', 'Language Fundamentals', 'SQL Queries'] }
            },
            {
                roundNumber: 4,
                id: 'oracle-r4-director-hr',
                name: 'Round 4: Managerial / HR Interview',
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

    Salesforce: {
        rounds: [
            {
                roundNumber: 1,
                id: 'salesforce-r1-hackerrank-oa',
                name: 'Round 1: Online Assessment',
                accepts: { roundTypes: ['online_assessment'] }
            },
            {
                roundNumber: 2,
                id: 'salesforce-r2-tech-1',
                name: 'Round 2: Technical Interview 1',
                accepts: { roundTypes: ['technical'] }
            },
            {
                roundNumber: 3,
                id: 'salesforce-r3-tech-2-systems',
                name: 'Round 3: Technical Interview 2',
                accepts: { roundTypes: ['technical'], topics: ['Graphs', 'Dynamic Programming', 'Heap & Priority Queue', 'Design (LRU, etc.)', 'System Design', 'Greedy'] }
            },
            {
                roundNumber: 4,
                id: 'salesforce-r4-manager-culture',
                name: 'Round 4: Managerial / Behavioural Interview',
                accepts: { roundTypes: ['hr', 'managerial', 'group_discussion', 'other'] }
            }
        ]
    },

    Flipkart: {
        rounds: [
            {
                roundNumber: 1,
                id: 'flipkart-r1-oa',
                name: 'Round 1: Online Assessment',
                accepts: { roundTypes: ['online_assessment'] }
            },
            {
                roundNumber: 2,
                id: 'flipkart-r2-machine-coding',
                name: 'Round 2: Machine Coding / Design Round',
                accepts: { roundTypes: ['technical', 'other'], topics: ['Design (LRU, etc.)', 'System Design'] }
            },
            {
                roundNumber: 3,
                id: 'flipkart-r3-advanced-problem-solving',
                name: 'Round 3: Technical + Managerial Interview',
                accepts: { roundTypes: ['technical', 'hr', 'managerial', 'group_discussion', 'other'] }
            }
        ]
    },

    'Goldman Sachs': {
        rounds: [
            {
                roundNumber: 1,
                id: 'goldman-r1-quant-oa',
                name: 'Round 1: Online Assessment',
                accepts: { roundTypes: ['online_assessment'] }
            },
            {
                roundNumber: 2,
                id: 'goldman-r2-coderpad-tech',
                name: 'Round 2: Technical Interview',
                accepts: { roundTypes: ['technical'] }
            },
            {
                roundNumber: 3,
                id: 'goldman-r3-final-onsite',
                name: 'Round 3: Final Interviews (Technical + Behavioural)',
                accepts: { roundTypes: ['technical', 'hr', 'managerial', 'group_discussion', 'other'], topics: ['System Design', 'HR & Behavioural', 'Resume & Projects'] }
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

    Accenture: {
        rounds: [
            {
                roundNumber: 1,
                id: 'accenture-r1-cognitive-pseudocode',
                name: 'Round 1: Online Assessment: Aptitude',
                accepts: { roundTypes: ['online_assessment'], categories: ['Aptitude', 'Interview'] }
            },
            {
                roundNumber: 2,
                id: 'accenture-r2-automata-coding',
                name: 'Round 2: Online Assessment: Coding',
                accepts: { roundTypes: ['online_assessment'], categories: ['DSA'] }
            },
            {
                roundNumber: 3,
                id: 'accenture-r3-communication-hr',
                name: 'Round 3: Technical + HR Interview',
                accepts: { roundTypes: ['technical', 'hr', 'managerial', 'group_discussion', 'other'] }
            }
        ]
    },

    Wipro: {
        rounds: [
            {
                roundNumber: 1,
                id: 'wipro-r1-elite-nlth',
                name: 'Round 1: Online Assessment',
                accepts: { roundTypes: ['online_assessment'] }
            },
            {
                roundNumber: 2,
                id: 'wipro-r2-technical-interview',
                name: 'Round 2: Technical Interview',
                accepts: { roundTypes: ['technical'] }
            },
            {
                roundNumber: 3,
                id: 'wipro-r3-hr-discussion',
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

    HCLTech: {
        rounds: [
            {
                roundNumber: 1,
                id: 'hcl-r1-first-careers-aptitude',
                name: 'Round 1: Online Assessment: Aptitude',
                accepts: { roundTypes: ['online_assessment'], categories: ['Aptitude', 'Interview'] }
            },
            {
                roundNumber: 2,
                id: 'hcl-r2-technical-coding',
                name: 'Round 2: Coding Round',
                accepts: { roundTypes: ['online_assessment', 'technical'], categories: ['DSA'] }
            },
            {
                roundNumber: 3,
                id: 'hcl-r3-technical-hr-managerial',
                name: 'Round 3: Technical + HR Interview',
                accepts: { roundTypes: ['technical', 'hr', 'managerial', 'group_discussion', 'other'] }
            }
        ]
    },

    'Tech Mahindra': {
        rounds: [
            {
                roundNumber: 1,
                id: 'techm-r1-conversant-cognitive',
                name: 'Round 1: Online Assessment: Aptitude',
                accepts: { roundTypes: ['online_assessment'], categories: ['Aptitude', 'Interview'] }
            },
            {
                roundNumber: 2,
                id: 'techm-r2-conversant-coding',
                name: 'Round 2: Online Assessment: Coding',
                accepts: { roundTypes: ['online_assessment'], categories: ['DSA'] }
            },
            {
                roundNumber: 3,
                id: 'techm-r3-technical-hr',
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
    },

    Genpact: {
        rounds: [
            {
                roundNumber: 1,
                id: 'genpact-r1-technical-analytical-screen',
                name: 'Round 1: Online Assessment',
                accepts: { roundTypes: ['online_assessment'] }
            },
            {
                roundNumber: 2,
                id: 'genpact-r2-domain-engineering',
                name: 'Round 2: Coding Round',
                accepts: { roundTypes: ['online_assessment', 'technical'], categories: ['DSA'] }
            },
            {
                roundNumber: 3,
                id: 'genpact-r3-leadership-discussion',
                name: 'Round 3: Technical + HR Interview',
                accepts: { roundTypes: ['technical', 'hr', 'managerial', 'group_discussion', 'other'] }
            }
        ]
    }
};

module.exports = COMPANY_ROUNDS_CONFIG;
