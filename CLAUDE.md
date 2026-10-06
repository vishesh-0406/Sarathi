# Sarathi

Campus placement prep app: `frontend/` (React 19 + Vite), `backend/` (Express 5 + MongoDB), `data/` (LeetCode catalog, matcher, and the Reddit ETL pipeline).

- All questions in the app are real: extracted from Reddit interview-experience posts, human-reviewed, and linked to the source post (`sourceUrl`, `provenance`). Never add invented questions, options or test cases, and never describe data as real unless it came through the pipeline.
- When asked to "extract the new Sarathi batch", follow `data/pipeline/EXTRACTION_GUIDE.md`.
- Tests: `cd backend && npm test` (uses the `sarathi_test` database, never the dev database) and `cd data && npm test`.
