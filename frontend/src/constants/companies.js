/**
 * Single source of truth for companies Sarathi covers.
 * v1 locks the UI to 6 flagship companies with real extracted reports;
 * the remaining 14 companies are archived below for easy v2 re-enable.
 *
 * - type:        'service' | 'product'
 * - role:        typical campus role(s) the company hires for
 * - rounds:      number of rounds in the standard campus hiring process
 * - description: one-line summary shown in the Companies directory
 * - homeRole:    optional shorter label used on the home page cards
 */
export const COMPANIES = [
    // Service-based (v1 active)
    { name: 'TCS', type: 'service', role: 'Ninja, Digital & Prime', rounds: 3, description: 'Explore TCS placement process, NQT test patterns, and real interview questions.' },

    // Product-based (v1 active)
    { name: 'Amazon', type: 'product', role: 'SDE-1 & Cloud', rounds: 4, description: 'Explore Amazon SDE OA patterns, Leadership Principles, and interview problems.' },
    { name: 'Google', type: 'product', role: 'Software Engineer', rounds: 5, description: 'Explore Google SWE interview rounds, DSA problems, and phone screen questions.' },
    { name: 'Microsoft', type: 'product', role: 'Software Development', rounds: 4, description: 'Explore Microsoft campus & off-campus hiring, Codility rounds, and interviews.' },
    { name: 'Salesforce', type: 'product', role: 'Associate SWE', rounds: 4, description: 'Explore Salesforce developer hiring, HackerRank rounds, and system design.' },
    { name: 'Uber', type: 'product', role: 'Software Engineer (L3)', rounds: 4, description: 'Explore Uber SDE-1 OA patterns, high-scale system design, and algorithms rounds.' },

    /* Archived for v2 — uncomment entries below to re-enable the remaining 14 companies:
    // Service-based (v2 archive)
    { name: 'Infosys', type: 'service', role: 'DSE & Specialist SWE', rounds: 3, description: 'Explore Infosys placement process, InfyTQ/DSE hiring, and preparation resources.' },
    { name: 'Accenture', type: 'service', role: 'ASE & FSE Careers', rounds: 3, description: 'Explore Accenture cognitive & technical assessments and coding problems.' },
    { name: 'Wipro', type: 'service', role: 'Elite & Turbo SWE', rounds: 3, description: 'Explore Wipro Elite NLTH placement process and interview preparation.' },
    { name: 'Cognizant', type: 'service', role: 'GenC & GenC Next', rounds: 3, description: 'Explore Cognizant GenC & GenC Next technical rounds and preparation.' },
    { name: 'Capgemini', type: 'service', role: 'Senior Analyst / SWE', rounds: 3, description: 'Explore Capgemini placement process, pseudo-code questions, and interviews.' },
    { name: 'HCLTech', type: 'service', role: 'Software Engineer', rounds: 3, description: 'Explore HCLTech First Careers program, technical assessments, and core engineering interviews.' },
    { name: 'Tech Mahindra', type: 'service', role: 'Associate Software Dev', rounds: 3, description: 'Explore Tech Mahindra Conversant rounds, Mindcraft assessments, and telecom engineering questions.' },
    { name: 'LTIMindtree', type: 'service', role: 'Edge & YIP Software', rounds: 3, description: 'Explore LTIMindtree Ignition & Spark hiring, cloud architecture rounds, and coding interviews.' },
    { name: 'Genpact', type: 'service', role: 'Software Developer', rounds: 3, description: 'Explore Genpact digital transformation assessments, analytics rounds, and domain consulting interviews.' },
    // Product-based (v2 archive)
    { name: 'Adobe', type: 'product', role: 'Member of Tech Staff', rounds: 4, description: 'Explore Adobe campus hiring process, coding rounds, and technical questions.' },
    { name: 'Oracle', type: 'product', role: 'Software Engineer', rounds: 4, description: 'Explore Oracle technical assessments, core CS topics, and interview questions.' },
    { name: 'Zoho', type: 'product', role: 'Machine Coding SWE', rounds: 5, description: 'Explore Zoho machine coding, advanced programming without libraries, and craft-first design rounds.' },
    { name: 'Flipkart', type: 'product', role: 'SDE-1 Machine Coding', rounds: 3, description: 'Explore Flipkart machine coding, SDE OA patterns, and high-concurrency e-commerce challenges.' },
    { name: 'Goldman Sachs', type: 'product', role: 'Engineering Analyst', homeRole: 'Engineering Campus', rounds: 3, description: 'Explore Goldman Sachs CoderPad technical rounds, quantitative puzzles, and low-latency systems.' },
    */
];

export const SERVICE_COMPANIES = COMPANIES.filter(c => c.type === 'service');
export const PRODUCT_COMPANIES = COMPANIES.filter(c => c.type === 'product');

/** Active company names, service-based first (used by filter dropdowns). */
export const COMPANY_NAMES = COMPANIES.map(c => c.name);

/** Active company names, product-based first (used by target-company pickers). */
export const COMPANY_NAMES_PRODUCT_FIRST = [...PRODUCT_COMPANIES, ...SERVICE_COMPANIES].map(c => c.name);

/** Companies featured on the home page, in display order. */
export const POPULAR_COMPANY_NAMES = ['Amazon', 'Google', 'Microsoft', 'TCS', 'Uber', 'Salesforce'];

const ACTIVE_COMPANY_SET = new Set(COMPANY_NAMES.map(name => name.toLowerCase()));

/** True when `name` belongs to the active company set. */
export function isActiveCompany(name) {
    return ACTIVE_COMPANY_SET.has(String(name || '').trim().toLowerCase());
}

/** Build a lowercase-keyed count map from a questions list. */
export function countQuestionsByCompany(questions) {
    const counts = {};
    if (!Array.isArray(questions)) return counts;
    for (const q of questions) {
        const key = String(q?.company || '').trim().toLowerCase();
        if (key) counts[key] = (counts[key] || 0) + 1;
    }
    return counts;
}

/** Format a company filter option label with an optional live question count. */
export function formatCompanyOption(name, counts, showCounts = true) {
    if (!showCounts || !counts) return name;
    const n = counts[String(name || '').trim().toLowerCase()] || 0;
    return `${name} (${n})`;
}

/** Sort companies so populated ones come first (highest count first), preserving original order on ties. */
export function sortCompaniesByCount(companies, counts) {
    return [...companies].sort((a, b) => {
        const diff = (counts[b.name.toLowerCase()] || 0) - (counts[a.name.toLowerCase()] || 0);
        return diff;
    });
}

/** Product and service companies alternated, so mixed lists don't cluster by one company type. */
export const COMPANY_DISPLAY_ORDER = PRODUCT_COMPANIES.flatMap((product, idx) =>
    [product.name, SERVICE_COMPANIES[idx]?.name].filter(Boolean)
);

export function getCompany(name) {
    return COMPANIES.find(c => c.name === name) || null;
}

export function getCompanyTypeLabel(type) {
    return type === 'product' ? 'Product' : 'Service';
}
