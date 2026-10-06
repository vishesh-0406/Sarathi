// Helpers for question provenance links (sourceUrl).

/** True when the URL points at a search results page rather than a specific post. */
export function isSearchUrl(url) {
    try {
        const parsed = new URL(url);
        return /\/search(\/|$)/i.test(parsed.pathname);
    } catch {
        return /\/search/i.test(String(url || ''));
    }
}

/** 'reddit' | 'linkedin' | 'x' | 'web' based on the URL host. */
export function getSourcePlatform(url) {
    let host;
    try {
        host = new URL(url).hostname.toLowerCase();
    } catch {
        host = String(url || '').toLowerCase();
    }
    if (host.includes('reddit.')) return 'reddit';
    if (host.includes('linkedin.')) return 'linkedin';
    if (host === 'x.com' || host.endsWith('.x.com') || host.includes('twitter.')) return 'x';
    return 'web';
}

const PLATFORM_NAMES = { reddit: 'Reddit', linkedin: 'LinkedIn', x: 'X', web: '' };

/** Honest label for a source link: search pages are not presented as the original post. */
export function getSourceLinkLabel(url) {
    if (isSearchUrl(url)) return 'Search related discussions';
    const platform = PLATFORM_NAMES[getSourcePlatform(url)];
    return platform ? `View original post on ${platform}` : 'View original post';
}
