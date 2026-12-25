# Sarathi real-data ETL pipeline

Turns real interview-experience posts into reviewed questions and topic trends across the **9 target companies** (`TCS`, `Infosys`, `Cognizant`, `LTIMindtree`, `Capgemini`, `Amazon`, `Google`, `Microsoft`, `Uber`), with a source link back to every post.

> **Source Status:**
> - **Active source:** GeeksforGeeks Interview Experiences (`geeksforgeeks.org/interview-experiences/`), imported into `state/raw_posts.json`.
> - **Deprecated / guarded Reddit sources:** Live fetching from Arctic Shift (`extract/arcticShift.js`), PullPush, and unauthenticated `reddit.com/*.json` is deprecated and disabled by default in `pipeline/run.js` due to HTTP 403/429 blocks and archive timeouts (existing historical Reddit posts remain preserved with provenance).

```
Extract     GeeksforGeeks (active) / archived Reddit -> state/raw_posts.json
Transform   1. prefilter                  ->  9 target companies + interview signals + real content
            2. extraction                 ->  state/extractions.json      (Claude Code chat, validated)
            3. normalize                  ->  output/candidates.json
               LeetCode match + official examples, merge duplicates, topic reports
Review      human / automated checks     ->  output/approved_questions.json, output/approved_topic_reports.json
Load        backend `npm run seed` (or admin POST /api/pipeline/trigger-now)
```

Nothing reaches students until a person has approved it.

## Running it

```bash
cd data
npm install

# 1. Collect new posts and export the next batch (25 posts by default)
npm run pipeline -- --since 2024-10-01      # first run: go back two years
npm run pipeline                             # later runs: only new posts are fetched

# 2. In a Claude Code chat in this repo, say: "extract the new Sarathi batch"
#    (Claude follows EXTRACTION_GUIDE.md and runs `npm run pipeline:import`)

# 3. Review every item, checking its source link
npm run pipeline:review

# 4. Load approved items into MongoDB
cd ../backend && npm run seed
```

Useful flags for `npm run pipeline --`:

| Flag | Meaning |
|---|---|
| `--since` / `--until YYYY-MM-DD` | Time window (default: last 90 days) |
| `--subreddits a,b` | Limit to some subreddits |
| `--max-posts N` | Batch size for extraction (default 25) |
| `--offline` | Do not fetch missing LeetCode descriptions |
| `--skip-fetch` | Explicitly skip live fetch (already default) |
| `--live-reddit` | Override deprecation guard and attempt legacy Arctic Shift fetch |
| `--extractor api` | Optional paid mode: call the Claude API directly (needs `ANTHROPIC_API_KEY` in `data/.env`) |

Collection is resumable: progress is saved after every page, so an interrupted run continues
where it stopped. Every post is extracted at most once.

### How often to run it

Running more often doesn't cost more, because posts are never processed twice. It only changes how fresh the data is.

| Months | Typical hiring activity | Collect | Extract + review |
|---|---|---|---|
| Jul – Dec | Peak campus hiring | daily | twice a week |
| Jan – Apr | Off-campus drives | every 3 days | weekly |
| May – Jun | Quiet | weekly | every 2 weeks |

## What gets kept

- **Questions:** only those a post actually describes, rewritten in our own words.
  - DSA questions that name a LeetCode problem use LeetCode's description and **official examples**. Problems that accept answers in any order are flagged, so grading ignores order.
  - Variants and non-LeetCode problems keep the post's description and get no test cases, so they are shown as not gradable.
- **Aptitude:** posts rarely include answer options, so aptitude items are kept as *reported questions* plus topic signals. Options are never invented.
- **Topic reports:** one per post, recording which topics came up in which round, including "they asked a DP question" mentions. These power the per-company hiring-trend view.
- **Duplicates:** the same question in several posts is merged; `provenance.reportCount` and `provenance.sources` keep every post.
- **Dropped:** posts that aren't first-hand experiences, companies outside the 9 target companies, and low-confidence extractions.

## Verified dataset snapshot (9 target companies)

Current reviewed outputs in `output/`:
- **`approved_questions.json` (`315` questions):** `208` from archived Reddit posts (`r/developersIndia`, `r/leetcode`, `r/cscareerquestionsIN`) + `107` from GeeksforGeeks (`40` matched to canonical LeetCode problems with official `testCases` for IDE grading; non-matched questions remain ungradable self-review/whiteboard items).
- **`approved_topic_reports.json` (`156` topic reports):** `135` from Reddit + `21` from GeeksforGeeks (`115` within the rolling 24-month window as of Dec 2026; `41` older than 24 months automatically pruned during `npm run seed`).

How verification works:
1. Strict schema validation against `EXTRACTION_SCHEMA` via `pipeline/importExtractions.js` (zero invented options, answers, or test cases).
2. Deterministic normalization & LeetCode cache verification (`pipeline/transform/normalize.js` against `leetcode_cache.json`, `leetcode_descriptions_cache.json`, `leetcode_examples_cache.json`), plus duplicate merging (`provenance.reportCount` and `provenance.sources`).
3. Review queue filtering (`pipeline/review.js` / `pipeline/review.js --auto`) keeping only concrete, high-confidence, first-hand interview items with `sourceUrl`.
4. Database enforcement (`backend/seedQuestions.js`) purging any non-target companies or non-pipeline records both before and after upserting.

## Privacy and fair use

- Reddit usernames are never requested or stored.
- `state/` (raw posts, extractions) is gitignored. Only reviewed output is meant to be committed.
- Arctic Shift is a free community service. The collector waits between requests and backs off when asked.
- Non-commercial use only. Commercial use of Reddit data needs Reddit's data licence.

## Tests

```bash
npm test   # fixtures only; no network or API calls
```
