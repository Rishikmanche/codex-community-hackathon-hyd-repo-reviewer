# ReviewOpt

**Budget-Aware Adaptive Multi-Agent Code Review Using Evidence-Guided Reasoning**

ReviewOpt investigates whether routing specialist reviewers and selecting evidence from a code change can reduce model tokens while retaining defect detection. It extends the PR Review Simulator with pull-request diffs, independent reviewer prompts, measured token budgets and a paired evaluation harness. The React/Vite dashboard, Express API, SQLite reports, repository analysis and offline demo share the original application.

[Manuscript](research/MANUSCRIPT.md) · [PDF](output/pdf/ReviewOpt.pdf) · [Protocol](research/PROTOCOL.md) · [Data manifest](research/aacr-manifest.json) · [Original report](research/REPORT.md)

## Findings

Across 12 held-out AACR-Bench PRs from six projects, adaptive review used **32.2% fewer tokens than fixed multi-agent review**. Its changed-line F1 fell by 8.2 percentage points. The paired project-bootstrap intervals were 18.5% to 40.1% for token savings and −30.0 to +15.7 points for F1 change. The study leaves preservation of defect detection unresolved.

| Real PR method | TP / FP / FN | Precision | Recall | F1 | Model tokens | Calls | Review time |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Rules | 0 / 1 / 27 | 0.0% | 0.0% | 0.0% | 0 | 0 | 0.027 s |
| Single | 3 / 2 / 24 | 60.0% | 11.1% | 18.8% | 18,911 | 12 | 146.0 s |
| Fixed | 3 / 2 / 24 | 60.0% | 11.1% | 18.8% | 55,871 | 36 | 414.9 s |
| Adaptive | 2 / 9 / 25 | 18.2% | 7.4% | 10.5% | 37,854 | 30 | 301.0 s |

Single review matched the fixed team's location F1 with about one third of the tokens. A qualitative audit found that both adaptive location matches described different failures from the reference comments. The 27 eligible references include seven human-origin comments and zero security labels. The [manuscript](research/MANUSCRIPT.md) covers the ablations, evidence checks and limitations.

On the 12 new synthetic patches, adaptive review used 4,455 tokens instead of 9,423 for fixed review, saving 52.7%. Both located one of eight planted defects. The [synthetic comparison](research/results/figures/synthetic.png) shows results for all four approaches and three controls.

![Token use, location F1 and paired differences for real PRs](research/results/figures/aacr.png)

## Run locally

Use Node.js 22+ and npm. No credentials are needed for the demo.

```sh
npm ci
npm run verify
npm start
```

Open http://localhost:4000. **Run local research demo** executes the original synthetic repository scan. Paste a public GitHub repository URL for an 8-file or expanded 20-file scan. Paste a URL such as `https://github.com/owner/repo/pull/123` for changed-line review. AI is off by default. Use `npm run dev:stack` for development.

| Endpoint | Behavior |
| --- | --- |
| `GET /api/health` | Service status and model availability |
| `POST /api/demo` | Original offline fixture, optional `expanded` |
| `POST /api/analyze` | JSON with `repo_url`, optional `expanded`, `enable_ai` and PR `token_budget` |
| `GET /api/result/:id` | Saved report, including PR revision and reviewer trace |

The PR path checks public visibility, reads paginated GitHub file patches and checks both revisions again. It supports up to 200 changed files, with 64 KiB per patch and 256 KiB total. Supported extensions are JS, JSX, TS, TSX and Python. Reports list excluded paths and incomplete patches. A GitHub read-only token is optional. The app stores reports in `server/.data` by default.

## Review policy

Correctness runs first. Security and reliability join when their changed-line or path signals fire, or when complexity reaches 120. Each sees an independent prompt. A complexity score combines edit count, hunk count, file count and control-flow signals. Risk weights govern shares of the remaining budget. The planner preserves complete hunks, prioritizes role-specific evidence and retains one neighboring line on each side of an edit. The full-context controls receive every eligible hunk.

The verifier requires a valid structured response, a changed-line anchor and a verbatim quote. A unique quote of at least 12 characters can repair a mistaken ID within the supplied context. Duplicate locations collapse to one report. A verified quote establishes provenance. It cannot establish that the claimed bug is real. The dashboard uses a common medium severity for model findings and retains the original heuristic scoring.

The application ceiling defaults to 16,384 tokens per PR. `REVIEWOPT_BUDGET` sets a server maximum from 1 to 65,536. The optional request cap can only lower it. The local adapter sends exact token IDs and caps generation. OpenAI input reservations use estimated chat framing, so actual usage can exceed a reservation. Missing usage or an overrun stops further calls. Incomplete reviews are flagged. GitHub excerpts and model outputs receive best-effort redaction.

## Reproduce local inference

The experiments used [Qwen2.5-Coder-1.5B-Instruct Q4_K_M](https://huggingface.co/Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF) with [llama.cpp b13849](https://github.com/ggml-org/llama.cpp/releases/tag/b13849), on an Apple Silicon Mac with 8 GiB RAM. Model assets live outside the project. From a separate temporary directory on macOS arm64, download and verify the exact artifacts.

```sh
curl -fL https://github.com/ggml-org/llama.cpp/releases/download/b13849/llama-b13849-bin-macos-arm64.tar.gz -o llama.tar.gz
curl -fL https://huggingface.co/Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF/resolve/f86cb2c1fa58255f8052cc32aeede1b7482d4361/qwen2.5-coder-1.5b-instruct-q4_k_m.gguf -o model.gguf
shasum -a 256 llama.tar.gz model.gguf
```

| Artifact | SHA-256 |
| --- | --- |
| Runtime | `81251262d9be4205a412143862b05153ebc55dad0ac7e9593fe5a5957c3aab04` |
| Weights | `cc324af070c2ecbfd324a30884d2f951a7ff756aba85cb811a6ec436933bb046` |

```sh
tar -xf llama.tar.gz
./llama-b13849/llama-server -m model.gguf --host 127.0.0.1 --port 18435 -c 8192 -np 1 -ngl 99 --no-webui --no-context-shift --no-warmup --log-disable
```

For local PR review in the dashboard, start the app with `ENABLE_AI=true LLAMA_PORT=18435 npm start` and opt in on the landing page. Local benchmark runs use the explicit `local` backend. A configured `LLAMA_PORT` takes priority for PRs. Repository enrichment retains its original OpenAI path. Hosted use requires server authorization and an opt-in request. The evaluation CLI also requires `REVIEWOPT_PAID_RUN=yes` for its `openai` backend. No paid API was used for the reported experiments.

## Evaluation

The original 24-fixture benchmark is checked against the [CSV](research/results.csv) and [JSON](research/results.json) during `npm run verify`. Its 90.91% all-rules F1 measures file/category labels in synthetic repositories. Its token counts are candidate payload sizes. The PR study measures changed-line agreement and actual inference tokens.

```sh
npm run evaluate -- synthetic test rules
npm run prepare:dataset
npm run evaluate -- aacr test local
npm run compare -- research/runs/aacr-test-local
npm run evaluate -- synthetic test local
npm run compare -- research/runs/synthetic-test-local
```

The first command is offline. Dataset preparation downloads pinned AACR-Bench v2.1 labels and public GitHub comparisons. After that step, local inference is offline. The benchmark uses a 24,576-token review ceiling, temperature zero, seed 42 and an independent context per call. Use `dev` for development cases. Use a fresh fourth argument for a new run directory. The [protocol](research/PROTOCOL.md) explains the project split, metrics, ablations and paired intervals.

| Corpus | Case results | Paired comparisons |
| --- | --- | --- |
| 12 real PRs, 6 projects | [CSV](research/results/aacr/results.csv) · [JSON](research/results/aacr/results.json) | [JSON](research/results/aacr/paired.json) |
| 12 synthetic changes | [CSV](research/results/synthetic/results.csv) · [JSON](research/results/synthetic/results.json) | [JSON](research/results/synthetic/paired.json) |

Regenerate the two [figures](research/results/figures) with `python3 research/plot.py` in a separate Python environment with matplotlib. The app itself has no Python dependency. Provider mocks in the test suite exercise failure handling and budgets. They contribute zero observations to the research tables.
