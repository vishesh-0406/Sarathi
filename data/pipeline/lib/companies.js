// Canonical company names (must match backend/config/companyRoundsConfig.js) and the
// ways people refer to them in posts. Ambiguous abbreviations (AWS, GS, CTS alone) are avoided.
const COMPANY_PATTERNS = {
    'TCS': /\bTCS\b|tata consultancy|\bNQT\b/i,
    'Infosys': /\binfosys\b|hackwithinfy|\binfy\b/i,
    'Wipro': /\bwipro\b/i,
    'Accenture': /\baccenture\b/i,
    'Cognizant': /\bcognizant\b|\bgenc\b/i,
    'Capgemini': /\bcapgemini\b/i,
    'HCLTech': /\bhcl\s?tech\b|\bhcl\b/i,
    'Tech Mahindra': /\btech\s?mahindra\b/i,
    'LTIMindtree': /\bltimindtree\b|\blti\s?mindtree\b|\bmindtree\b/i,
    'Genpact': /\bgenpact\b/i,
    'Amazon': /\bamazon\b/i,
    'Google': /\bgoogle\b/i,
    'Microsoft': /\bmicrosoft\b/i,
    'Adobe': /\badobe\b/i,
    'Oracle': /\boracle\b/i,
    'Salesforce': /\bsalesforce\b/i,
    'Uber': /\buber\b/i,
    'Zoho': /\bzoho\b/i,
    'Flipkart': /\bflipkart\b/i,
    'Goldman Sachs': /\bgoldman\b/i
};

const COMPANY_NAMES = Object.keys(COMPANY_PATTERNS);

// Companies mentioned in a piece of text, most-mentioned first
function detectCompanies(text) {
    const counts = [];
    for (const [name, pattern] of Object.entries(COMPANY_PATTERNS)) {
        const global = new RegExp(pattern.source, 'gi');
        const hits = (String(text || '').match(global) || []).length;
        if (hits > 0) counts.push([name, hits]);
    }
    return counts.sort((a, b) => b[1] - a[1]).map(([name]) => name);
}

module.exports = { COMPANY_NAMES, COMPANY_PATTERNS, detectCompanies };
