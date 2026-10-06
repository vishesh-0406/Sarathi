import { COMPANY_DISPLAY_ORDER } from '../constants/companies';

const companyRank = (name) => {
    const idx = COMPANY_DISPLAY_ORDER.findIndex(c => c.toLowerCase() === String(name).toLowerCase());
    return idx === -1 ? Number.MAX_SAFE_INTEGER : idx;
};

/**
 * Round-robins a question list across companies (in COMPANY_DISPLAY_ORDER) so that
 * an "All companies" view doesn't show one company's questions in a long block.
 */
export function interleaveByCompany(list) {
    if (!list || list.length <= 1) return list;

    const companyMap = new Map();
    for (const q of list) {
        const comp = q.company || 'Other';
        if (!companyMap.has(comp)) {
            companyMap.set(comp, []);
        }
        companyMap.get(comp).push(q);
    }

    const companyLists = Array.from(companyMap.keys())
        .sort((a, b) => companyRank(a) - companyRank(b))
        .map(comp => companyMap.get(comp));
    const maxLen = Math.max(...companyLists.map(l => l.length));

    const interleaved = [];
    for (let i = 0; i < maxLen; i++) {
        for (const l of companyLists) {
            if (i < l.length) {
                interleaved.push(l[i]);
            }
        }
    }
    return interleaved;
}
