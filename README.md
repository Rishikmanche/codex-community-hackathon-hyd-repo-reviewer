# PR Review Simulator — budget-aware repository review

A research-oriented static review assistant for public GitHub repositories. It prioritizes files, extracts evidence using deterministic checks, and optionally asks an LLM to enrich the findings. It reviews a snapshot of a repository, not a pull-request diff, and is not a substitute for a human reviewer or security scanner.

## Run it

Requirements: Node.js 22+, npm.

```bash
npm ci
npm run build
npm start
```

Open http://localhost:4000 and choose **Run local research demo** for a complete report without credentials, GitHub network access, or an AI key. To review a public repository, enter its GitHub URL. The expanded mode considers up to 20 files instead of eight. Reports can be downloaded as JSON.

For development, run `npm run dev:stack`. For production checks:
```bash
npm run verify
```
This builds the frontend, runs the tests, and regenerates the research results.

## Architecture

React/Vite client → Express API → public GitHub commit/tree/blob retrieval → bounded path-based file triage → deterministic rule engine → redacted evidence → optional LLM enrichment → SQLite-backed JSON report. The built client and API are served together.

The checks target possible hardcoded credentials, debugging statements, long functions, weak variable names and async error handling. They are heuristics and may produce false positives or miss defects. Scope and coverage are displayed; no whole-repository coverage is implied.

## Research: context reduction versus detection coverage

The reproducible synthetic experiment uses 24 fixture repositories with 288 file observations and 120 planted file/category labels. No live language-model calls are used for these measurements.

| Method | Context tokens | Reduction | Precision | Recall | F1 |
| --- | ---: | ---: | ---: | ---: | ---: |
| All source, all rules | 133,560 | baseline | 83.33% | 100% | 90.91% |
| Eight selected files | 92,973 | 30.39% | 81.82% | 60% | 69.23% |
| Eight files, focused evidence | 12,833 | 90.39% | 81.82% | 60% | 69.23% |
| Expanded scan, focused evidence | 21,097 | 84.20% | 83.33% | 100% | 90.91% |

These are candidate payload token counts and heuristic detection metrics, not actual API bills or measured LLM accuracy. Expanded mode covers all 12 files in these fixtures; it does not guarantee full coverage on larger repositories. The fixtures are correlated and intentionally constructed around the five rules.

- [Research report, methodology and limitations](research/REPORT.md)
- [Per-fixture CSV](research/results.csv)
- [Machine-readable results](research/results.json)
- [Reproducible benchmark](research/benchmark.mjs)

## Configuration

Copy `server/.env.example` to `server/.env` if needed; never commit keys. A GitHub token is optional and improves rate limits. AI enrichment requires an explicitly enabled server, a configured OpenAI key and user opt-in. Code excerpts may be sent to the provider; redaction is best-effort and not a confidentiality guarantee. By default, AI is disabled and the rule-only review works without a paid key. If enrichment fails, the local rule report is still returned.

## Deploy

A Dockerfile and Render Blueprint are included. To deploy, connect this repository/branch to Render as a Docker web service and use `/api/health` as its health check. The Blueprint defaults to free hosting and AI disabled. Set secrets through the host's environment settings only. Free service availability, quotas, cold starts and ephemeral storage vary; reports may be lost when a service restarts or redeploys. Use persistent storage for durable reports. There is no live deployment claimed by this branch.

## API

- `GET /api/health` — service status and AI availability
- `POST /api/demo` — synthetic fixture review (`expanded` optional)
- `POST /api/analyze` — JSON body with `repo_url`, optional `expanded` and `enable_ai`
- `GET /api/result/:id` — retrieve a saved review

Private repositories, arbitrary network URLs and oversized files are not supported. Reports include a heuristic score, not a certified security or code-quality rating. Review findings before making changes.

## Next research steps

Evaluate on independently labeled real pull-request diffs and human reviews, compare against AST rules and full-context LLM baselines, quantify actual token usage, and assess reviewer agreement and prompt-injection robustness.
