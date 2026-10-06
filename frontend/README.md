# Sarathi — Frontend

React 19 + Vite single-page app for **Sarathi**, a campus placement preparation platform:
company-wise hiring roadmaps, a DSA arena with a Monaco-based code editor (code runs on the
Sarathi backend), aptitude MCQs, interview question prep, timed mock assessments and a
readiness tracker ("Sankalp").

## Prerequisites

- Node.js 20+
- The Sarathi backend (`../backend`) running and reachable

## Setup

```bash
npm install
cp .env.example .env   # then adjust if needed
```

`.env` settings:

| Variable       | Default                     | Description                                   |
| -------------- | --------------------------- | --------------------------------------------- |
| `VITE_API_URL` | `http://localhost:5000/api` | Base URL of the Sarathi backend REST API      |

## Scripts

```bash
npm run dev      # start the Vite dev server with HMR
npm run build    # production build into dist/
npm run preview  # serve the production build locally
npm run lint     # run ESLint
```

## Notes

- Running or submitting code requires a signed-in account (the backend rejects guests with 401).
- Shared configuration lives in `src/config.js` (API URL) and `src/constants/companies.js`
  (the list of supported companies).
