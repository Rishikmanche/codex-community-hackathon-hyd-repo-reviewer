# PR Review Simulator

An AI code review app for newbie vibe coders and a lightweight agent for devs.

Paste a public GitHub repository URL and the app will inspect the repo, pick the most important files, run review checks, and return a structured PR-style dashboard with issues, explanations, fixes, and a repo score.

## What it does

- Accepts a GitHub repo URL
- Fetches the repo tree from the GitHub API
- Selects the top 5-8 highest-signal source files
- Runs rule-based checks for common review issues
- Optionally enriches results with OpenAI-generated explanations and fixes
- Shows the output in a polished glassmorphism dashboard

## Why this exists

- Gives beginner-friendly review feedback without requiring a full local code setup
- Acts like a review assistant for developers who want fast repo-level signal
- Keeps the experience simple: paste a link, review the findings, download the report

## Stack

- Frontend: React + Vite + Tailwind CSS
- Backend: Node.js + Express
- Storage: SQLite-like local persistence via `sql.js`
- AI: OpenAI optional, with mock fallback when no API key is present

## Folder structure

```text
pr-review-simulator/
├── client/
│   ├── src/
│   │   ├── components/
│   │   ├── lib/
│   │   ├── pages/
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── index.html
│   ├── package.json
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   └── vite.config.js
├── server/
│   ├── src/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── utils/
│   │   ├── app.js
│   │   └── index.js
│   ├── .env.example
│   └── package.json
├── package.json
└── sample-output.json
```

## Backend overview

### Core services

- `server/src/services/githubService.js`
  - Parses GitHub repo URLs
  - Fetches repo metadata and recursive file tree
  - Downloads prioritized file contents

- `server/src/services/analyzer.js`
  - Scores files using extension, folder, and filename heuristics
  - Detects:
    - `console.log`
    - long functions over 50 lines
    - missing `try/catch` around risky code
    - hardcoded secrets with regex
    - weak naming patterns
  - Produces a severity summary and repo score

- `server/src/services/aiService.js`
  - Uses OpenAI if `OPENAI_API_KEY` is configured
  - Falls back to deterministic mock review text if not

- `server/src/services/reviewService.js`
  - Orchestrates the full analysis pipeline
  - Persists results for `GET /api/result/:id`

### API

- `POST /api/analyze`
  - Body:
    ```json
    {
      "repo_url": "https://github.com/owner/repo"
    }
    ```

- `GET /api/result/:id`
  - Returns a previously saved analysis result

## Frontend overview

### Screens

1. Landing page
   - Repo URL input
   - Analyze CTA
   - Demo repo quick-fill chips

2. Loading screen
   - Fake progress steps
   - Progress bar
   - Review skeleton placeholders

3. Results dashboard
   - Critical / High / Medium / Low cards
   - Expandable issue list
   - Code snippets
   - Suggested fixes
   - Repo score
   - Severity filter
   - Download report button
   - Copy fix action

## File selection strategy

The backend prioritizes 5-8 files based on:

- Extensions: `.js`, `.jsx`, `.ts`, `.tsx`, `.py`
- Paths containing `src/`, `api/`, `lib/`
- Filenames like `index`, `main`, `app`, `server`, `router`
- Lightweight penalties for config-like or generated-looking files

## Environment setup

### Requirements

- Node.js 18+
- npm 9+

### Local setup

1. Copy the server env template:

   ```bash
   cp server/.env.example server/.env
   ```

2. Install dependencies from the project root:

   ```bash
   npm install
   ```

3. Start both apps:

   ```bash
   npm run dev
   ```

4. Open:

   - Frontend: `http://127.0.0.1:5173`
   - Backend health: `http://localhost:4000/api/health`

## Optional AI setup

If you want real AI-written explanations and fixes, update `server/.env`:

```bash
OPENAI_API_KEY=your_key_here
OPENAI_MODEL=gpt-4o-mini
```

If no key is provided, the app still works in mock-AI mode.

## Demo flow

1. Paste a public GitHub repo URL
2. The server fetches the repo tree
3. The analyzer picks the most important files
4. Rule checks produce structured issues
5. AI optionally polishes the explanation/fix text
6. The UI renders the final review dashboard

## Sample output

See [`sample-output.json`](./sample-output.json) for a representative API response.

## Notes

- This app is designed to feel approachable for newbie vibe coders while still being useful as an agent-like review tool for devs.
- Public GitHub repos work best.
- A GitHub token is optional but recommended if you want higher API rate limits.
