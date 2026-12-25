/**
 * Provenance verifier for approved_questions.json.
 * Checks each unique Reddit post in approved_questions.json via Reddit's public .json
 * endpoint (with a polite User-Agent and ~1s delay between requests), with fallback to
 * Arctic Shift post-metadata API (arctic-shift.photon-reddit.com/api/posts/ids).
 *
 * Note: Unauthenticated Reddit .json, PullPush, and Arctic Shift endpoints are deprecated
 * for live scraping (frequently returning HTTP 403/429); GeeksforGeeks is the active source.
 * Non-Reddit URLs and unreachable endpoints safely classify as "unknown".
 *
 * Tags every question with:
 *   - "live": removed_by_category === null and selftext is not [removed]/[deleted]
 *   - "archived_removed": removed by moderators/automod/reddit or deleted/404
 *   - "unknown": non-post URL or network failure
 *
 * Usage: node pipeline/checkSourceStatus.js [--delay-ms=1000]
 */
const fs = require('fs');
const path = require('path');

const APPROVED_QUESTIONS_PATH = path.join(__dirname, 'output', 'approved_questions.json');
const USER_AGENT = 'Sarathi-Provenance-Checker/1.0 (+https://github.com/vishesh-0406/Sarathi)';
const ARCTIC_IDS_URL = 'https://arctic-shift.photon-reddit.com/api/posts/ids';

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

const extractPostId = (url) => {
    const m = String(url || '').match(/reddit\.com\/r\/[^/]+\/comments\/([a-z0-9]+)/i);
    return m ? m[1].toLowerCase() : null;
};

function toRedditJsonUrl(url) {
    const clean = String(url || '').split('?')[0].replace(/\/+$/, '');
    return `${clean}.json?raw_json=1`;
}

function classifyPostRecord(post) {
    if (!post) return 'archived_removed';
    if (
        post.removed_by_category === null &&
        post.selftext !== '[removed]' &&
        post.selftext !== '[deleted]'
    ) {
        return 'live';
    }
    return 'archived_removed';
}

function classifyRedditPayload(payload) {
    const listing = Array.isArray(payload) ? payload[0] : payload;
    return classifyPostRecord(listing?.data?.children?.[0]?.data);
}

async function checkUrlViaReddit(url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
        const res = await fetch(toRedditJsonUrl(url), {
            headers: {
                'User-Agent': USER_AGENT,
                'Accept': 'application/json'
            },
            signal: controller.signal
        });
        if (res.status === 404 || res.status === 410) {
            return { status: 'archived_removed', httpStatus: res.status };
        }
        if (res.status === 403 || res.status === 429) {
            return { status: 'unknown', blocked: true, httpStatus: res.status };
        }
        if (!res.ok) {
            return { status: 'unknown', httpStatus: res.status };
        }
        const json = await res.json();
        return { status: classifyRedditPayload(json), httpStatus: res.status };
    } catch (err) {
        return { status: 'unknown', error: err.message };
    } finally {
        clearTimeout(timer);
    }
}

async function fetchArcticShiftBatch(ids, delayMs) {
    const byId = new Map();
    for (let i = 0; i < ids.length; i += 50) {
        const chunk = ids.slice(i, i + 50);
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 15000);
        try {
            const res = await fetch(`${ARCTIC_IDS_URL}?ids=${encodeURIComponent(chunk.join(','))}`, {
                headers: { 'User-Agent': USER_AGENT, 'Accept': 'application/json' },
                signal: controller.signal
            });
            if (res.ok) {
                const json = await res.json();
                for (const post of (json.data || [])) {
                    if (post?.id) byId.set(String(post.id).toLowerCase(), post);
                }
            }
        } catch {
            // Network errors stay 'unknown'
        } finally {
            clearTimeout(timer);
        }
        if (i + 50 < ids.length && delayMs > 0) await sleep(delayMs);
    }
    return byId;
}

async function main() {
    const delayArg = process.argv.find(a => a.startsWith('--delay-ms='));
    const delayMs = delayArg ? Number(delayArg.split('=')[1]) : 1000;

    const questions = JSON.parse(fs.readFileSync(APPROVED_QUESTIONS_PATH, 'utf8'));
    const uniqueUrls = new Set();
    for (const q of questions) {
        if (q.sourceUrl) uniqueUrls.add(q.sourceUrl);
        for (const s of (q.provenance?.sources || [])) {
            if (s?.url) uniqueUrls.add(s.url);
        }
    }

    const urlList = [...uniqueUrls];
    const urlStatusMap = new Map();
    const blockedUrls = [];
    console.log(`Checking ${urlList.length} unique source URL(s) across ${questions.length} questions via Reddit .json...`);

    let redditBlockedConsecutive = 0;
    for (let i = 0; i < urlList.length; i++) {
        const url = urlList[i];
        const postId = extractPostId(url);
        if (!postId) {
            urlStatusMap.set(url, 'unknown');
            continue;
        }

        // If Reddit blocked consecutive requests with 403/429, defer remaining IDs to Arctic Shift lookup
        if (redditBlockedConsecutive >= 2) {
            blockedUrls.push(url);
            continue;
        }

        const result = await checkUrlViaReddit(url);
        if (result.blocked) {
            redditBlockedConsecutive++;
            blockedUrls.push(url);
            if (redditBlockedConsecutive === 2) {
                console.log(`Reddit .json returned HTTP ${result.httpStatus}; querying remaining URLs via Arctic Shift metadata API...`);
            }
        } else {
            redditBlockedConsecutive = 0;
            urlStatusMap.set(url, result.status);
        }

        if (i + 1 < urlList.length && delayMs > 0 && redditBlockedConsecutive < 2) {
            await sleep(delayMs);
        }
    }

    if (blockedUrls.length > 0) {
        const blockedIds = [...new Set(blockedUrls.map(extractPostId).filter(Boolean))];
        const arcticMap = await fetchArcticShiftBatch(blockedIds, delayMs);
        for (const url of blockedUrls) {
            const id = extractPostId(url);
            const post = id ? arcticMap.get(id) : null;
            urlStatusMap.set(url, post ? classifyPostRecord(post) : 'unknown');
        }
    }

    const counts = { live: 0, archived_removed: 0, unknown: 0 };
    const updated = questions.map(q => {
        const urls = [
            q.sourceUrl,
            ...(q.provenance?.sources || []).map(s => s?.url)
        ].filter(Boolean);
        const statuses = urls.map(u => urlStatusMap.get(u) || 'unknown');
        let sourceStatus = 'unknown';
        if (statuses.includes('live')) sourceStatus = 'live';
        else if (statuses.includes('archived_removed')) sourceStatus = 'archived_removed';
        counts[sourceStatus]++;
        return { ...q, sourceStatus };
    });

    fs.writeFileSync(APPROVED_QUESTIONS_PATH, `${JSON.stringify(updated, null, 2)}\n`);
    console.log('Updated approved_questions.json:', {
        totalQuestions: updated.length,
        uniqueUrlsChecked: urlList.length,
        checkedViaArcticShift: blockedUrls.length,
        counts
    });
}

if (require.main === module) {
    main().catch(err => {
        console.error('checkSourceStatus failed:', err);
        process.exit(1);
    });
}

module.exports = { classifyPostRecord, classifyRedditPayload, checkUrlViaReddit, extractPostId };
