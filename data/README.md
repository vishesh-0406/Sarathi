# Sarathi data

Every question in Sarathi comes from a real candidate interview experience (GeeksforGeeks as the active source, plus archived Reddit posts), was
reviewed, and links back to the source post it came from. Currently scoped to **9 target companies**: `TCS`, `Infosys`, `Cognizant`, `LTIMindtree`, `Capgemini`, `Amazon`, `Google`, `Microsoft`, `Uber`.

| Path | What it is |
|---|---|
| `pipeline/` | The ETL pipeline: GeeksforGeeks (active) / archived Reddit (deprecated live fetch) → prefilter → extraction → LeetCode matching → review → `pipeline/output/`. See [pipeline/README.md](pipeline/README.md). |
| `pipeline/output/approved_questions.json` | **315** reviewed questions (`208` Reddit, `107` GeeksforGeeks; `40` with official LeetCode test cases) loaded into MongoDB (`npm run seed` in `backend/`). |
| `pipeline/output/approved_topic_reports.json` | **156** reviewed "which topics came up" signals (`135` Reddit, `21` GeeksforGeeks; `115` within the 24-month DB window), used for hiring-trend views. |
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
- Every record keeps `sourceUrl` (the original GeeksforGeeks or Reddit post) and `provenance` (all posts that reported it, extraction confidence).
- Usernames/authors are never collected. Questions are rewritten in our own words.
- Aptitude questions from posts usually have no answer options, so they are shown as *reported questions* and counted in topic trends rather than turned into made-up MCQs.
- DSA questions with no reliable test cases are shown but marked "not gradable" by the backend instead of using placeholder cases.

The original 2,000 curated (non-real) questions were removed in October 2026; they remain in git history.
