/**
 * Sarathi ETL pipeline: GeeksforGeeks (active) / archived Reddit -> prefilter -> extraction -> normalize
 * -> output/candidates.json. Nothing reaches the app until a human approves it with review.js.
 *
 * Note on Reddit sources: Arctic Shift, PullPush, and unauthenticated reddit.com/*.json are
 * deprecated/guarded by default due to rate-limiting and blocks. By default `run.js` reuses
 * state/raw_posts.json (including GeeksforGeeks batches) unless `--live-reddit` is passed.
 *
 * Extraction modes:
 *   chat (default, free): writes the next batch of posts to state/to_extract.json; a Claude Code
 *     chat session extracts them (see pipeline/EXTRACTION_GUIDE.md) and runs importExtractions.js.
 *   api (paid): calls the Claude API directly; needs ANTHROPIC_API_KEY.
 *
 * Usage:
 *   node pipeline/run.js                                  # collect new posts, export next batch for chat extraction
 *   node pipeline/run.js --dry-run --since 2026-07-01     # collect + prefilter only
 *   node pipeline/run.js --extractor api --max-posts 20   # paid API extraction
 *
 * Options:
 *   --since YYYY-MM-DD   start of the window (default: 90 days ago)
 *   --until YYYY-MM-DD   end of the window (default: now)
 *   --subreddits a,b     override config.subreddits
 *   --companies a,b      limit extraction batch to specific companies
 *   --max-posts N        posts per extraction batch (default 25)
 *   --extractor chat|api extraction mode (default chat)
 *   --dry-run            stop after prefiltering
 *   --offline            do not fetch missing LeetCode descriptions
 *   --skip-fetch         reuse posts already saved in state/raw_posts.json (default behavior)
 *   --live-reddit        override deprecation guard and attempt legacy Arctic Shift fetch
 */
const path = require('path');
const fs = require('fs');
const config = require('./config');
const { readJson, writeJson } = require('./lib/store');
const { collectPosts, weekWindows } = require('./extract/arcticShift');
const { prefilter, assessPost } = require('./transform/prefilter');
const { buildCandidates } = require('./lib/buildCandidates');

// Optional data/.env (e.g. ANTHROPIC_API_KEY, SARATHI_EXTRACT_MODEL)
const envFile = path.join(__dirname, '..', '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

function parseArgs(argv) {
    const args = { maxPosts: 25, extractor: 'chat' };
    for (let i = 0; i < argv.length; i++) {
        const flag = argv[i];
        const next = () => argv[++i];
        if (flag === '--since') args.since = next();
        else if (flag === '--until') args.until = next();
        else if (flag === '--subreddits') args.subreddits = next().split(',').map(s => s.trim()).filter(Boolean);
        else if (flag === '--companies') args.companies = next().split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
        else if (flag === '--max-posts') args.maxPosts = Number(next());
        else if (flag === '--extractor') args.extractor = next();
        else if (flag === '--dry-run') args.dryRun = true;
        else if (flag === '--offline') args.offline = true;
        else if (flag === '--skip-fetch') args.skipFetch = true;
        else if (flag === '--live-reddit') args.liveReddit = true;
        else throw new Error(`Unknown option: ${flag}`);
    }
    args.since = args.since ? new Date(args.since) : new Date(Date.now() - 90 * 86400000);
    args.until = args.until ? new Date(args.until) : new Date();
    if (Number.isNaN(args.since.getTime()) || Number.isNaN(args.until.getTime())) throw new Error('Invalid --since/--until date');
    if (!Number.isInteger(args.maxPosts) || args.maxPosts < 0) throw new Error('--max-posts must be a non-negative integer');
    if (!['chat', 'api'].includes(args.extractor)) throw new Error('--extractor must be "chat" or "api"');
    return args;
}

const estimateCost = (posts) => {
    const { pricePerMTok, estimatedOutputTokensPerPost } = config.extraction;
    const inputTokens = posts.reduce((sum, p) => sum + Math.ceil((p.title.length + p.selftext.length) / 4) + 900, 0);
    const outputTokens = posts.length * estimatedOutputTokensPerPost;
    return (inputTokens * pricePerMTok.input + outputTokens * pricePerMTok.output) / 1e6;
};

async function main() {
    const args = parseArgs(process.argv.slice(2));
    console.log(`Window: ${args.since.toISOString().slice(0, 10)} -> ${args.until.toISOString().slice(0, 10)}`);

    // ---- Extract ----
    const rawStore = readJson(config.paths.rawPosts, {});
    const allowLiveReddit = Boolean(args.liveReddit) && !args.skipFetch;
    if (!allowLiveReddit) {
        console.log('[INFO] Dead/rate-limited Reddit fetchers (Arctic Shift / PullPush / unauthenticated .json) are deprecated and guarded by default.');
        console.log(`[INFO] Reusing ${Object.keys(rawStore).length} saved posts in state/raw_posts.json (active source: GeeksforGeeks). Pass --live-reddit to override.`);
    }
    if (allowLiveReddit) {
        // cursors[subreddit] = { from, to }: the contiguous time range already fetched
        const cursors = readJson(config.paths.fetchCursors, {});
        const sinceIso = args.since.toISOString();
        const startAfter = {};
        for (const [sub, range] of Object.entries(cursors)) {
            if (range.from <= sinceIso) startAfter[sub] = range.to;
        }

        const { posts, gaps, scanned } = await collectPosts({
            subreddits: args.subreddits,
            since: args.since,
            until: args.until,
            startAfter,
            windows: weekWindows,
            // Prefilter before storing so rejected noise never bloats raw_posts.json;
            // fetch_cursors.json already records scanned pages for resumability.
            onPage: ({ subreddit, posts: fresh, cursor }) => {
                let keptCount = 0;
                for (const post of fresh) {
                    const verdict = assessPost(post);
                    if (verdict.keep) {
                        rawStore[post.id] = { ...post, companies: verdict.companies };
                        keptCount++;
                    }
                }
                const prev = cursors[subreddit];
                const from = prev && prev.from <= sinceIso && prev.to >= sinceIso ? prev.from : sinceIso;
                cursors[subreddit] = { from, to: cursor };
                if (keptCount > 0) writeJson(config.paths.rawPosts, rawStore);
                writeJson(config.paths.fetchCursors, cursors);
            },
            onProgress: ({ subreddit, month, scanned: seen, total }) =>
                process.stdout.write(`\r  r/${subreddit} ${month}: scanned ${seen} posts, ${total} relevant titles   `)
        });
        process.stdout.write('\n');
        const resumed = Object.keys(startAfter).filter(s => !args.subreddits || args.subreddits.includes(s));
        if (resumed.length) console.log(`  Resumed from saved progress for: ${resumed.map(s => `r/${s}`).join(', ')}`);
        console.log(`Extract: scanned ${scanned} posts, ${posts.length} new with relevant titles (${Object.keys(rawStore).length} stored in total).`);
        if (gaps.length) {
            console.warn(`  Warning: the archive was busy; ${gaps.length} subreddit(s) stopped early. Rerun the same command to continue:`);
            gaps.forEach(g => console.warn(`   - r/${g.subreddit} from ${g.from.slice(0, 16)}: ${g.error}`));
        }
    }

    // ---- Transform 1: prefilter ----
    const extractions = readJson(config.paths.extractions, {});
    const inWindow = Object.values(rawStore).filter(p => {
        const t = new Date(p.createdAt);
        return t >= args.since && t <= args.until && (!args.subreddits || args.subreddits.includes(p.subreddit));
    });
    const { kept, dropped } = prefilter(inWindow);
    const pending = kept.filter(p => !extractions[p.id]);
    console.log(`Prefilter: ${kept.length} of ${inWindow.length} look like interview experiences; ${pending.length} not yet extracted.`);
    console.log('  Dropped because:', dropped);

    const targeted = args.companies
        ? pending.filter(p => (p.companies || []).some(c => args.companies.includes(c.toLowerCase())))
        : pending;
    if (args.companies) {
        console.log(`Company filter: ${targeted.length} pending posts match [${args.companies.join(', ')}].`);
    }
    const batch = targeted.slice(0, args.maxPosts);

    if (args.dryRun) {
        console.log(`Next extraction batch: ${batch.length} posts.`);
        batch.slice(0, 15).forEach(p => console.log(`  - [${p.companies.join(', ')}] ${p.title.slice(0, 90)}  ${p.url}`));
        console.log('Dry run: nothing exported or extracted.');
        return;
    }

    if (args.extractor === 'chat') {
        // ---- Transform 2 (free): hand the batch to a Claude Code chat session ----
        writeJson(config.paths.toExtract, {
            createdAt: new Date().toISOString(),
            posts: batch.map(({ id, subreddit, title, selftext, createdAt, url, flair, companies }) =>
                ({ id, subreddit, title, selftext, createdAt, url, flair, companiesDetected: companies }))
        });
        console.log(`Exported ${batch.length} posts to ${path.relative(process.cwd(), config.paths.toExtract)}.`);
        console.log('Next: in a Claude Code chat, ask "extract the new Sarathi batch" (see pipeline/EXTRACTION_GUIDE.md).');
        return;
    }

    // ---- Transform 2 (paid): Claude API extraction, cached per post so reruns never pay twice ----
    console.log(`Claude API extraction: ${batch.length} posts with ${config.extraction.model} (effort ${config.extraction.effort}), approx. $${estimateCost(batch).toFixed(2)}.`);
    const { extractQuestions } = require('./transform/claudeExtractor');
    let done = 0;
    for (const post of batch) {
        const result = await extractQuestions(post);
        extractions[post.id] = { extractedAt: new Date().toISOString(), ...result };
        writeJson(config.paths.extractions, extractions);
        done++;
        console.log(`  [${done}/${batch.length}] ${result.ok ? `${result.data.rounds.reduce((n, r) => n + r.questions.length, 0)} questions` : `skipped: ${result.reason}`} - ${post.title.slice(0, 70)}`);
    }

    // ---- Transform 3: normalize + merge into the review queue ----
    const summary = await buildCandidates({ offline: args.offline });
    console.log(`Normalize: ${summary.questions} questions and ${summary.topicReports} topic reports (${summary.pending} awaiting review).`);
    console.log('  Notes:', summary.skipCounts);
    console.log('Next: node pipeline/review.js');
}

main().catch(err => {
    console.error(`\nPipeline failed: ${err.message}`);
    if (err.status === 401) console.error('Set ANTHROPIC_API_KEY (in data/.env or your shell) before running extraction.');
    process.exit(1);
});
