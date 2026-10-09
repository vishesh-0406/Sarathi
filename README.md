# 🧭 Sarathi — Campus Placement Preparation from Real Interview Experiences

[![React](https://img.shields.io/badge/React-19-blue.svg?logo=react)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF.svg?logo=vite)](https://vitejs.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-20+-green.svg?logo=node.js)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-5-black.svg?logo=express)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose%209-47A248.svg?logo=mongodb)](https://www.mongodb.com/)

Students preparing for placements rarely know what companies are asking **now**. Sarathi collects
real interview experiences that candidates post on Reddit, extracts the questions and topics,
and shows them per company with the **hiring trends of the last two years**. Every question
links back to the post it came from.

Supported companies: TCS, Infosys, Wipro, Accenture, Cognizant, Capgemini, HCLTech, Tech Mahindra,
LTIMindtree, Genpact, Amazon, Google, Microsoft, Adobe, Oracle, Salesforce, Uber, Zoho, Flipkart,
Goldman Sachs.

## Features

- **Real questions only.** DSA, aptitude and interview (HR, projects, core CS) questions extracted from candidates' posts, reviewed by a person, each with a link to the original Reddit post and "reported in N posts".
- **Hiring trends per company (last 24 months).** Which topics come up and how often, which are rising or falling, the usual round mix, and when reports peak (hiring seasons).
- **Coding IDE.** Monaco editor with Python, JavaScript, Java and C++. LeetCode-style solutions run in a test harness (arrays, strings, `TreeNode`, `ListNode`). DSA questions that match a LeetCode problem are graded against LeetCode's official examples, including "answer in any order" problems.
- **Company roadmaps and mock tests** built from the same real questions.
- **Sankalp tracker.** Readiness score, per-round practice coverage, activity heatmap and countdown, computed by a transparent formula whose goals are capped by the real questions available (`backend/services/readinessService.js`).
- **Secure accounts.** Email OTP (hashed codes, attempt limits, cooldowns), JWT, rate limiting, admin-only data writes, and code execution that cannot read server secrets.

## The data pipeline

```
Reddit (Arctic Shift archive, free)          r/developersIndia, r/leetcode, r/cscareerquestionsIN, r/csMajors
   │  extract: page through posts by date, resumable
   ▼
Prefilter (free)                              supported company + interview signals + real content
   ▼
Extraction (free, in a Claude Code chat)      structured questions + topic signals, validated against a JSON schema
   ▼
Normalize                                      LeetCode matching, official examples, de-duplication across posts
   ▼
Human review                                   approve / reject each item after checking the source post
   ▼
MongoDB                                        questions + topic reports → per-company trends
```

Details: [`data/pipeline/README.md`](data/pipeline/README.md). Rules the data follows: nothing is invented (no
made-up questions, answer options or test cases), every item keeps its source links, and Reddit usernames are never stored.

## Architecture

```
frontend/  React 19 + Vite SPA (Monaco editor, plain fetch, React Context)
   │  VITE_API_URL
   ▼
backend/   Express 5 REST API ── MongoDB (Mongoose)
   ├── auth (JWT + email OTP), questions, roadmaps, trends, tracker, mock tests
   ├── code execution service (child processes with timeout, output cap, stripped env)
   └── pipeline sync (loads reviewed pipeline output; admin only)
data/      Reddit ETL pipeline, LeetCode catalog and matcher
```

Full endpoint reference: [`backend/API.md`](backend/API.md).

## Quick start

Prerequisites: Node.js 20+, MongoDB (local or Atlas), and for running code: Python 3, a JDK, and `g++` (optional; set `GXX_PATH`).

```bash
git clone https://github.com/vishesh-0406/Sarathi.git
cd Sarathi

# Backend
cd backend
cp .env.example .env       # set JWT_SECRET (and email credentials if you want real emails)
npm install
npm run seed               # sets up companies and loads reviewed real questions
npm start                  # http://127.0.0.1:5000

# Frontend (new terminal)
cd frontend
cp .env.example .env
npm install
npm run dev                # http://localhost:5173

# Data pipeline (to add more real questions)
cd data
npm install
npm run pipeline           # collect new posts and export the next batch
# then, in a Claude Code chat: "extract the new Sarathi batch"
npm run pipeline:review    # approve / reject, then `npm run seed` in backend/
```

Without email credentials the backend uses a throwaway [Ethereal](https://ethereal.email) inbox and logs a preview link for each email.

## Tests

```bash
cd backend && npm test     # unit + API tests against a separate "sarathi_test" database
cd data && npm test        # pipeline tests (fixtures, no network)
```

## Code execution sandbox

Students' code never runs directly on the server. Every Run/Submit starts a throwaway Docker
container from the `sarathi-runner` image (`backend/sandbox/Dockerfile`: Python 3.11, Node 18,
OpenJDK 17, g++ 12) with:

| Limit | Docker option | Protects against |
|---|---|---|
| No network | `--network none` | Sending data out, downloading tools |
| 512 MB RAM, no swap | `--memory`, `--memory-swap` | Exhausting server memory ("Memory Limit Exceeded") |
| 1 CPU | `--cpus 1` | Starving other users |
| 128 processes | `--pids-limit` | Fork bombs |
| Read-only image, in-memory `/tmp` | `--read-only`, `--tmpfs` | Tampering with the runtime |
| Unprivileged user, no capabilities | `--user 10001`, `--cap-drop ALL`, `no-new-privileges` | Privilege escalation |
| Time limit | `timeout` inside the container | Infinite loops ("Time Limit Exceeded") |
| Only its own folder | `-v <run folder>:/code`, `--rm` | Reading other files; leftovers between runs |

```bash
docker build -t sarathi-runner backend/sandbox   # once (≈1 GB)
cd backend && npm run test:sandbox                # attacks each limit to prove it holds
```

Set `CODE_RUNNER=local` to run code as plain local processes during development without Docker (not isolated).
Containers share the host kernel, so this is the standard protection for a project like this, not a
guarantee against kernel exploits; large judges add stronger layers (gVisor, Firecracker microVMs).

## Security notes
- Write endpoints for questions, companies and the pipeline require an admin account (`npm run make-admin -- you@example.com`).

## License

MIT. Questions are rewritten summaries of public posts and link to their sources; LeetCode problem descriptions and examples belong to LeetCode.
