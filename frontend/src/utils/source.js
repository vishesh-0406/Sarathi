// Helpers for question provenance links (sourceUrl) and external LeetCode links.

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

/**
 * Honest label for a source link:
 * - archived_removed: clearly marks posts removed upstream while still linking to the thread
 * - search URLs: never presented as the original post
 */
export function getSourceLinkLabel(url, sourceStatus, sourceName) {
    if (sourceStatus === 'archived_removed') {
        return 'Captured while live · body later removed on Reddit';
    }
    if (isSearchUrl(url)) return 'Search related discussions';
    if (sourceName && String(sourceName).trim()) {
        return `Source: ${String(sourceName).trim()}`;
    }
    const platform = PLATFORM_NAMES[getSourcePlatform(url)];
    return platform ? `View original post on ${platform}` : 'View original post';
}

/** Resolve a clickable LeetCode problem URL from a matchedProblems entry. */
export function getLeetCodeUrl(match) {
    if (!match) return null;
    if (match.problemUrl) return match.problemUrl;
    if (match.slug) return `https://leetcode.com/problems/${match.slug}/`;
    if (match.problemName) {
        const slug = String(match.problemName)
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '');
        if (slug) return `https://leetcode.com/problems/${slug}/`;
    }
    return null;
}
