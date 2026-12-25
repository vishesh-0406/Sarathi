/**
 * DEPRECATED FOR LIVE COLLECTION: Reddit posts via the Arctic Shift archive API
 * (https://github.com/ArthurHeitmann/arctic_shift).
 *
 * Live unauthenticated Reddit sources (Arctic Shift, PullPush, and reddit.com/*.json)
 * are deprecated/guarded due to frequent HTTP 403/429 blocks and archive timeouts.
 * GeeksforGeeks interview experiences (imported into state/raw_posts.json) is the
 * active collection source. Kept for legacy compatibility and unit-tested pagination.
 */
const config = require('../config');

const POST_FIELDS = ['id', 'title', 'selftext', 'created_utc', 'score', 'num_comments', 'subreddit', 'link_flair_text', 'over_18'];

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function fetchPage(params, { fetchImpl = fetch } = {}) {
    const url = `${config.arcticShift.baseUrl}?${new URLSearchParams(params)}`;

    for (let attempt = 0; attempt <= config.arcticShift.maxRetries; attempt++) {
        let res;
        try {
            res = await fetchImpl(url, {
                headers: { 'User-Agent': config.arcticShift.userAgent },
                signal: AbortSignal.timeout(config.arcticShift.requestTimeoutMs)
            });
        } catch (err) {
            if (attempt === config.arcticShift.maxRetries) throw err;
            await sleep(2000 * 2 ** attempt);
            continue;
        }

        const body = await res.json().catch(() => ({}));
        if (res.ok && Array.isArray(body.data)) return body.data;

        // Their server answers "Timeout. Maybe slow down a bit" (422) or 429 when busy
        const resetSeconds = Number(res.headers.get('x-ratelimit-reset')) || 0;
        if (attempt === config.arcticShift.maxRetries) {
            throw new Error(`Arctic Shift request failed (${res.status}): ${body.error || 'unknown error'}`);
        }
        await sleep(Math.max(resetSeconds * 1000, 3000 * 2 ** attempt));
    }
    return [];
}

function* monthWindows(since, until) {
    let start = new Date(since);
    const end = new Date(until);
    while (start < end) {
        const next = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
        yield [start, next < end ? next : end];
        start = next;
    }
}

// 7-day sub-windows avoid Arctic Shift 422 timeouts on high-traffic subreddits like r/leetcode
function* weekWindows(since, until) {
    let start = new Date(since);
    const end = new Date(until);
    const WEEK_MS = 7 * 86400000;
    while (start < end) {
        const next = new Date(Math.min(start.getTime() + WEEK_MS, end.getTime()));
        yield [start, next];
        start = next;
    }
}

const toPost = (raw) => ({
    id: raw.id,
    subreddit: raw.subreddit,
    title: raw.title || '',
    selftext: raw.selftext || '',
    createdAt: new Date(raw.created_utc * 1000).toISOString(),
    score: raw.score ?? null,
    numComments: raw.num_comments ?? null,
    flair: raw.link_flair_text || null,
    url: `https://www.reddit.com/r/${raw.subreddit}/comments/${raw.id}/`
});

/**
 * Collects posts whose titles match config.titlePattern. Arctic Shift's text search is slow and
 * often times out, so we list every post in each month window (paging by creation time) and
 * filter titles locally. Author names are deliberately not requested or stored.
 *
 * Resumable: `startAfter[subreddit]` skips time already fetched, and `onPage` is called after
 * every page with the new posts and a cursor (everything before it has been fetched), so the
 * caller can save progress. If a page keeps failing, that subreddit stops at the gap so the
 * next run resumes there instead of silently skipping posts.
 */
async function collectPosts({ subreddits = config.subreddits, since, until, startAfter = {}, windows = monthWindows, onPage = () => {}, onProgress = () => {}, fetchImpl } = {}) {
    const byId = new Map();
    const gaps = [];
    let scanned = 0;

    for (const subreddit of subreddits) {
        const resumeFrom = startAfter[subreddit] ? new Date(startAfter[subreddit]) : null;
        const subSince = resumeFrom && resumeFrom > since ? resumeFrom : since;
        let failed = false;

        for (const [from, to] of windows(subSince, until)) {
            if (failed) break;
            let after = from.toISOString();
            for (;;) {
                let page;
                try {
                    page = await fetchPage({
                        subreddit,
                        after,
                        before: to.toISOString(),
                        sort: 'asc',
                        limit: config.arcticShift.pageSize,
                        fields: POST_FIELDS.join(',')
                    }, { fetchImpl });
                } catch (err) {
                    gaps.push({ subreddit, from: after, to: to.toISOString(), error: err.message });
                    failed = true;
                    break;
                }

                scanned += page.length;
                const fresh = [];
                for (const raw of page) {
                    if (!raw.over_18 && config.titlePattern.test(raw.title || '') && !byId.has(raw.id)) {
                        const post = toPost(raw);
                        byId.set(raw.id, post);
                        fresh.push(post);
                    }
                }

                // limit=auto returns a variable page size, so a window is done only when a page comes back empty
                const pageComplete = page.length === 0;
                // Continue from the newest post on this page
                const cursor = pageComplete
                    ? to.toISOString()
                    : new Date((page[page.length - 1].created_utc + 1) * 1000).toISOString();
                await onPage({ subreddit, posts: fresh, cursor });
                onProgress({ subreddit, month: from.toISOString().slice(0, 7), scanned, total: byId.size });

                await sleep(config.arcticShift.delayMs);
                if (pageComplete) break;
                after = cursor;
            }
        }
    }

    return { posts: [...byId.values()], gaps, scanned };
}

module.exports = { collectPosts, fetchPage, monthWindows, weekWindows, toPost };
