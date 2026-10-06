import { API_BASE_URL } from '../config';
import { useFetchJson } from './useFetchJson';

/**
 * Site-wide counts from GET /api/stats ({ companies, questions, byCategory, sourcePosts, ... }).
 * `stats` is null while loading or when the server is unreachable, so callers show "—".
 */
export function useSiteStats() {
    const { data, loading, error } = useFetchJson(`${API_BASE_URL}/stats`);
    const stats = data && typeof data === 'object' && typeof data.questions === 'number' ? data : null;
    return { stats, loading, error };
}

/** Hiring trends for one company (GET /api/companies/:company/trends); pass a falsy company to skip. */
export function useCompanyTrends(company) {
    const url = company && company !== 'All'
        ? `${API_BASE_URL}/companies/${encodeURIComponent(company)}/trends`
        : null;
    const { data, loading, error, reload } = useFetchJson(url);
    return { trends: data && typeof data === 'object' ? data : null, loading, error, reload };
}
