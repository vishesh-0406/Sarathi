import { useCallback, useEffect, useState } from 'react';

/**
 * Fetches JSON from `url` whenever it changes (pass null to skip).
 * Returns { data, error, loading, reload }; stale responses are aborted.
 */
export function useFetchJson(url) {
    const [reloadCount, setReloadCount] = useState(0);
    const [result, setResult] = useState({ key: null, data: null, error: null });
    const requestKey = url ? `${url}#${reloadCount}` : null;

    useEffect(() => {
        if (!url) return undefined;
        const controller = new AbortController();

        fetch(url, { signal: controller.signal })
            .then(async (res) => {
                const body = await res.json().catch(() => null);
                if (!res.ok) {
                    throw new Error(body?.message || `Request failed (HTTP ${res.status})`);
                }
                return body;
            })
            .then((data) => setResult({ key: requestKey, data, error: null }))
            .catch((err) => {
                if (err.name === 'AbortError') return;
                setResult({ key: requestKey, data: null, error: err.message || 'Unable to reach the Sarathi server.' });
            });

        return () => controller.abort();
    }, [url, requestKey]);

    const reload = useCallback(() => setReloadCount((c) => c + 1), []);
    const settled = requestKey !== null && result.key === requestKey;

    return {
        data: settled ? result.data : null,
        error: settled ? result.error : null,
        loading: requestKey !== null && !settled,
        reload
    };
}
