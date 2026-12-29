# Budget-aware evidence selection for repository code review

**Technical research report (prototype; not peer-reviewed)**

## Abstract
We investigate whether a bounded, evidence-focused code-review pipeline can reduce candidate model input while preserving detections from a simple static rule engine. Across 24 deterministic synthetic repository fixtures (288 file observations, 120 positive file/category labels), eight-file triage with evidence extraction reduces measured candidate context by 90.39% but attains only 60% recall. A broader scan of up to 20 files reduces context by 84.20% with 100% recall on this small constructed corpus. These results establish a reproducible coverage–context trade-off, not a claim of real-world LLM reviewer accuracy.

## 1. Research question and related work
Can file prioritization and evidence extraction lower the amount of code forwarded to a reviewer model without losing the findings of a lightweight rule-based detector? Context-aware review is a broader research problem: ContextCRBench evaluates context-aware code review; Agent-as-a-Judge studies agentic evaluation. Our experiment is narrower and neither reproduces those benchmarks nor claims comparable accuracy.

## 2. Pipeline and experimental protocol
1. Generate 12 mixed-location and 12 low-priority stress fixtures using deterministic rotations of the same 12 files. Each fixture has five planted file/category targets plus clean controls, including a benign debugging statement in a comment. The stress fixtures move positive examples into lower-priority paths. Ground-truth labels are embedded alongside generation and cover security, debugging, error handling, maintainability and readability; they are not independently annotated.
2. Run the same deterministic rule engine with four payload modes: all files; up to eight path-ranked files; evidence-focused JSON from the selected files; and evidence-focused JSON from up to 20 ranked files. Compare distinct predicted (file, category) pairs with the planted labels. Evidence forwarding is capped at 10 findings.
3. Tokenize candidate JSON payloads using js-tiktoken and the o200k_base encoding. Report corpus totals and micro-averaged precision (TP/(TP+FP)), recall (TP/(TP+FN)) and F1. Redact test credentials before evidence is exported. No LLM is called for evaluation; the context count excludes provider overhead and system prompts.

Reproduction: from repository root, run `npm ci` then `npm run benchmark`. Raw per-fixture results: [CSV](results.csv) and [JSON](results.json). Dataset generator: [fixture.js](../server/src/services/fixture.js). Benchmark implementation: [benchmark.mjs](benchmark.mjs).

## 3. Results

| Mode | TP | FP | FN | Precision | Recall | F1 | Context tokens | Reduction |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| All source | 120 | 24 | 0 | .8333 | 1.0000 | .9091 | 133,560 | — |
| Selected source | 72 | 16 | 48 | .8182 | .6000 | .6923 | 92,973 | 30.39% |
| Selected evidence | 72 | 16 | 48 | .8182 | .6000 | .6923 | 12,833 | 90.39% |
| Expanded evidence | 120 | 24 | 0 | .8333 | 1.0000 | .9091 | 21,097 | 84.20% |

The eight-file mode recalls 66.67% of mixed-location labels versus 53.33% of the low-priority stress labels. Evidence extraction preserves the detected file/category pairs in this corpus, while triage itself drops findings. Expanded mode reaches baseline recall because all 12 fixture files fit within its 20-file cap. The comment control produces false positives; it demonstrates why syntax-aware analysis is a useful next step.

## 4. Limitations and threats to validity
- The fixtures are small, correlated variants of rule-specific synthetic templates; they do not represent 24 independent real-world projects. Labels are authored by the implementation, and synthetic recall is likely optimistic.
- Metrics are for file/category detections, not line-level localization, patch correctness, severity calibration or actual human-review usefulness.
- Tokenization of candidate payloads is a proxy for model input efficiency, not recorded model API spending. No real model was evaluated or compared with a full-context model in this experiment.
- The baseline examines every fixture file, not every file of an arbitrarily large real repository. Larger repositories, ignored files, unsupported syntax, rate limits, size limits and the finding cap can reduce coverage.
- Heuristics can confuse comments with code. The optional LLM stage may provide incorrect suggestions; redaction is not a guarantee against secret disclosure, and prompt injection remains a concern.
- The self-audit in the JSON is an unlabeled engineering snapshot, not an additional accuracy benchmark.

## 5. Conclusion and next work
Evidence-only forwarding is the promising savings mechanism here; the file budget is the principal observed recall bottleneck. An expanded scan is the safer default for quality-sensitive reviews on small repos. Future studies should use independently labeled public PR diffs, AST-based baselines, real provider usage, multiple models and human review, with pre-registered metrics and held-out projects.

## References
- Hu et al., ContextCRBench, 2025. https://arxiv.org/abs/2511.07017
- Zhuge et al., Agent-as-a-Judge: Evaluate Agents with Agents, ICML 2025. https://proceedings.mlr.press/v267/zhuge25a.html
- OpenAI, tiktoken. https://github.com/openai/tiktoken
