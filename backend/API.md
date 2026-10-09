# Sarathi API

Base URL: `http://localhost:5000/api` (configurable with `PORT` / `HOST`).
All bodies are JSON. Authenticated routes need `Authorization: Bearer <token>`.

| Auth level | Meaning |
|---|---|
| Public | No token needed |
| User | Valid token for a verified account |
| Admin | User whose `role` is `admin` (grant with `npm run make-admin -- you@example.com`) |

Errors are returned as `{ "message": "..." }` with a suitable status code (400 validation, 401 no/invalid token, 403 forbidden, 404 not found, 422 not gradable, 429 rate limited, 502 email delivery failed).

## Auth — `/api/auth`

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/register` | Public | `{ name, email, password(≥8), targetCompany? }` → 201 `{ requiresVerification: true, email }`. Emails a 6-digit code (valid 15 min). |
| POST | `/verify-email` | Public | `{ email, otp }` → `{ token, user }`. 5 wrong codes lock the code; an already-verified email gets 400 (use `/login`). |
| POST | `/resend-otp` | Public | `{ email }` → generic success (30 s cooldown per account). |
| POST | `/login` | Public | `{ email, password }` → `{ token, user }`. Unverified accounts get 403 `{ requiresVerification: true }` and a new code. |
| POST | `/forgot-password` | Public | `{ email }` → generic success; emails a reset code if the account exists. |
| POST | `/reset-password` | Public | `{ email, otp, newPassword(≥8) }` → `{ token, user }`. 5 wrong codes lock the code. |
| GET | `/me` | User | Current profile. |
| PUT | `/profile` | User | `{ name?, targetCompany? }` → profile. |

`user` / profile shape: `{ _id, name, email, role, targetCompany, solvedCount, bookmarksCount, hasCompletedOnboarding, onboardedAt, targetPlacementDate, mockTestReports, createdAt }`.

Rate limits (per IP, 15 min): login 20, OTP checks 15, email-sending endpoints 8.

## Data model in brief

Every question comes from a reviewed Reddit interview-experience post (`dataOrigin: "pipeline"`):

- `sourceUrl` is the exact post; `provenance.sources[]` lists every post that reported it, with `reportCount`, `confidence`, `detailLevel` (`full_statement` / `summary` / `mention`), `role` and `hiringType`.
- `topic` is from a fixed list (see `data/pipeline/lib/extractionSchema.js`), so filters and trends can count reliably.
- Aptitude questions reported in posts have no answer options (`options: []`); they are shown as reported questions, not quizzes.
- DSA `testCases` are LeetCode's official examples when the question matches a LeetCode problem, otherwise empty (submissions return 422). `anyOrder: true` on a case means outputs are compared order-insensitively.

## Stats — `GET /api/stats` (Public)

`{ companies, questions, byCategory: { DSA, Aptitude, Interview }, topicReports, sourcePosts, latestReportAt }`, all computed from the database.

## Questions — `/api/questions`

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/` | Public | Filters: `company`, `category` (DSA/Aptitude/Interview), `difficulty`, `topic`. Without `company`, results are interleaved across companies. |
| GET | `/random` | Public | One random question matching the same filters. |
| GET | `/:id` | Public | One question. |
| POST | `/` | Admin | Create. |
| PUT | `/:id` | Admin | Update (schema-validated). |
| DELETE | `/:id` | Admin | Delete. |

Hidden grading cases (`hiddenTestCases`) are never returned by these endpoints.

## Companies — `/api/companies`

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/` | Public | All companies. |
| GET | `/:company/roadmap` | Public | Questions grouped into that company's rounds (a practice template, not an official process), plus stats. Each round's `description`, `placementRule` and `reportedTopics` are computed from the real questions placed in it; `company.topReportedTopics` likewise. Returns 200 with `hasData: false` and empty rounds when no real reports exist yet. |
| GET | `/:company/trends` | Public | Hiring trends for the last 24 months from reviewed Reddit reports: topic frequency per category (with rising/falling labels once each half-year has ≥ 3 reports), round mix, reports per quarter, most-reported questions, latest source posts. |
| POST | `/` | Admin | `{ name, type }` |
| PUT | `/:id` | Admin | Update. |
| DELETE | `/:id` | Admin | Delete. |

## Code execution — `/api/code` (User, 20 requests/min per account)

| Method | Path | Body | Description |
|---|---|---|---|
| POST | `/run` | `{ language, code, input?, expectedOutput? }` | Single run. Without an expected output the status is `Executed` (not graded). |
| POST | `/run-all` | `{ language, code, testCases: [{ input, output }] }` | Runs the visible/custom cases → `{ status, passedCount, totalCount, duration, cases[] }`. |
| POST | `/submit` | `{ language, code, questionId }` | Grades against the question's **stored** sample + hidden cases (client cases are ignored). Hidden cases are reported without their data. 422 if the question has no test cases. Accepted solutions are added to the user's solved list. |

`language`: `python`, `javascript`, `java`, `cpp`. `complexity` in the submit response is a static-analysis **estimate**; `duration` is the measured run time on the server.

## User progress — `/api/user` (User)

| Method | Path | Description |
|---|---|---|
| GET | `/tracker` | Readiness dashboard (formula-based score, round clearance estimates, heatmap, countdown, recommendations). |
| POST | `/bookmark` | `{ questionId }` toggles a bookmark. |
| POST | `/quiz-attempt` | `{ questionId, selectedOption }` — graded on the server, returns `{ isCorrect }`. |
| PUT | `/target-company` | `{ targetCompany }` |
| PUT | `/target-date` | `{ targetDate }` |

## Mock tests — `/api/user/mock-test` (User)

| Method | Path | Description |
|---|---|---|
| POST | `/start` | `{ company, roundNumber, isComprehensive }` → `{ testSession }` (answers stripped). Each question has `autoGraded`, and an `answerGuide` checklist when it is not auto-graded. The server remembers which questions were served. |
| POST | `/submit` | `{ answers: { [questionId]: { selectedOption \| codeAnswer + language \| responseText } } }`. Only MCQs and DSA questions with test cases are graded; every one of those that was served counts (unanswered = wrong). Interview questions (no model answer is stored) and DSA questions without test cases are returned for self-review with `graded: false`, `isCorrect: null` and the checklist. `score` is the percentage of graded questions correct, or `null` if none were graded; the report also has `gradedCount` and `selfReviewCount`. Late submissions (after time limit + 2 min) are recorded but cannot pass. |
| GET | `/reports` | Past reports. |
| POST | `/onboarding` | `{ targetCompany, targetPlacementDate? }` |

## Pipeline — `/api/pipeline` (Admin)

| Method | Path | Description |
|---|---|---|
| POST | `/sync-company` | `{ company, questions[], cycleYear? }` upserts questions for one company (validated first; ids are preserved). |
| POST | `/enforce-retention` | `{ company? }` prunes pipeline-ingested questions older than 2 years. |
| GET | `/retention-audit` | Question counts by company and year. |
| GET | `/scheduler-status` | Background worker status. |
| POST | `/trigger-now` | Runs a sync now from `data/pipeline/output/approved_questions.json` (if present). |

## Health

`GET /ping` → `pong`
