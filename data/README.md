# Sarathi data

Every question in Sarathi comes from a real interview experience posted on Reddit, was
reviewed by a person, and links back to the post it came from.

| Path | What it is |
|---|---|
| `pipeline/` | The ETL pipeline: Reddit (Arctic Shift archive) → prefilter → extraction → LeetCode matching → human review → `pipeline/output/`. See [pipeline/README.md](pipeline/README.md). |
| `pipeline/output/approved_questions.json` | Reviewed questions loaded into MongoDB (`npm run seed` in `backend/`). |
| `pipeline/output/approved_topic_reports.json` | Reviewed "which topics came up" signals per post, used for hiring-trend views. |
| `matchers/` | Maps DSA questions to LeetCode problems (title-based, offline) and fetches public problem descriptions. |
| `leetcode_cache.json` | LeetCode's public problem list (id, title, slug, difficulty, premium flag). |
| `leetcode_descriptions_cache.json`, `leetcode_examples_cache.json` | Descriptions and examples for matched LeetCode problems. |

## How a question gets in

1. `npm run pipeline` collects new posts and exports the next batch (free).
2. A Claude Code chat extracts questions from the batch, following `pipeline/EXTRACTION_GUIDE.md` (free).
3. `npm run pipeline:review`: you approve or reject each item after checking the source post.
4. `npm run seed` in `backend/` loads the approved items.

## Rules the data follows

- Only questions a post actually describes. No invented questions, answer options or test cases.
- Every record keeps `sourceUrl` (the exact Reddit post) and `provenance` (all posts that reported it, extraction confidence).
- Reddit usernames are never collected. Questions are rewritten in our own words.
- Aptitude questions from posts usually have no answer options, so they are shown as *reported questions* and counted in topic trends rather than turned into made-up MCQs.
- DSA questions with no reliable test cases are shown but marked "not gradable" by the backend instead of using placeholder cases.

The original 2,000 curated (non-real) questions were removed in October 2026; they remain in git history.
