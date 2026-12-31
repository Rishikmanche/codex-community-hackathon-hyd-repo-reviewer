# Budget-Aware Adaptive Multi-Agent Code Review Using Evidence-Guided Reasoning

> ReviewOpt · Empirical software engineering · December 2026

### Abstract

We evaluated ReviewOpt on 12 pull requests from six held-out projects and 12 synthetic patches. The adaptive policy routed independent correctness, security and reliability reviewers and selected evidence under a token budget. On real changes, Qwen2.5-Coder 1.5B used 37,854 tokens with adaptive review and 55,871 with fixed review. The 32.2% reduction coincided with a drop in changed-line F1 from 18.8% to 10.5%. Single review reached 18.8% with 18,911 tokens. Inspection of the two adaptive matches found different explanations from those in the references. The experiment supports token savings against fixed review and leaves preservation of defect detection unestablished.

### Research question

When a pull request changes a few lines, separate reviewers can spend more tokens rereading the same code than examining distinct risks. ReviewOpt asks whether the total cost of review can fall while preserving the ability to detect defects. We compare adaptive review to a fixed set of specialists, a single full-context reviewer and the existing deterministic rules. We track actual input and generated tokens, the number of model calls and elapsed time. We distinguish agreement on a changed line from agreement about the failure at that line.

### Related work

CodeReviewer learns representations of diffs and review discussions for quality estimation, comment generation and refinement [1]. CodeAgent uses interacting reviewers and a supervisory agent [2]. ReviewOpt instead gives isolated specialists individual evidence windows and uses deterministic checks to merge their reports. This permits a direct accounting of the cost of each additional model call.

ContextCRBench separates line localization from comment generation and investigates the value of surrounding context [3]. AACR-Bench combines original discussion with model-suggested findings checked by experts [4]. We use a small project-disjoint subset of the latter and test a narrower question about context within the diff. The upstream semantic judge and its repository-wide inputs differ from our protocol. Our scores therefore describe this experiment alone.

### Contribution

The central contribution is a review policy whose decisions can be traced to changed lines, risk signals and a token ledger. A second contribution is a paired experiment that isolates the effects of routing, context and verification. A third is a reproducible comparison of location matches with the substance of the corresponding defect reports.

## Method

### From pull request to evidence

The application fetches public GitHub pull-request metadata and paginated file patches [5]. It rechecks base and head revisions after retrieval. Each unified hunk has separate old and new line counters. The parser checks declared lengths and aggregate additions and deletions. Unsupported languages, missing patches, incomplete hunks and deletion-only files are skipped and reported. Each addition gets a stable integer ID. The model sees redacted code, filenames, hunk boundaries and IDs. No code from the reviewed project is executed.

### Routing and allocation

Let D be additions plus deletions, H the number of hunks, F the number of files, and C the count of changed lines that match control-flow or expression patterns. The complexity score is D + 3H + 4F + C. Correctness always runs. Security and reliability run when the corresponding lexical signals occur in changed code or file paths. All three run when complexity reaches 120. Signals include access and credential terms for security, and asynchronous work, error handling and resources for reliability. These are heuristic thresholds, chosen for the prototype.

Each active reviewer receives weight 1 + sqrt(s), where s is its risk count. The orchestrator assigns the remaining budget in proportion to the weights of reviewers still waiting. It calculates the share again after each call using actual consumption. For a reviewer of weight w, the adaptive completion allowance is min(320, 144 + ceil(complexity / 3 + 12w)). It may be reduced to fit the remaining share.

### Context and validation

Specialists prioritize hunks with more role-specific signals. They retain the edit and one neighboring line on either side. Correctness covers every hunk. A specialist with no signals on a complex change also sees every hunk. The planner can remove lower-ranked whole hunks to fit a budget. Full-context reviewers receive the entire eligible patch or skip the call.

The model returns an ID, a quote, a failure description and a fix. A claim needs a verbatim substring on the supplied added line. A unique quote of at least 12 characters can correct a mistaken ID in the same prompt. The first supported claim at each location wins. This tests textual grounding. A plausible quote can coexist with a mistaken explanation.

### Measurement

The local provider renders the chat template and tokenizes it before admission. It sends the resulting token IDs with a completion ceiling, rejects unexpected context lengths and records actual input and generated counts. The trace includes every attempted call, rejected claim, skipped reviewer and latency. An unknown usage value stops further calls.

## Experimental design

### Data and separation

We use AACR-Bench v2.1 [4], whose reference comments were reviewed by experts independently of ReviewOpt. We select JavaScript, TypeScript and Python projects with MIT or Apache-2.0 licenses and at most 200 reported changed lines. A project-level split based on hashed names puts Cline and browser-use in development. The other six projects supply 12 held-out PRs. We reconstruct the upstream three-dot comparisons and pin their hashes. Development smoke tests informed the prompt and unique-quote correction. The test cases were subsequently evaluated under a single frozen policy.

The held-out subset contains 500 additions in 38 eligible files. We include right-side Code Defect and Security Vulnerability references that intersect an addition. There are 27 eligible references, seven originally written by humans. All 27 are code-defect labels. One retained PR has no eligible label. The synthetic study uses four separate development families and twelve held-out snippets, with eight planted problems and four clean controls. Synthetic labels are project-authored.

### Comparison and controls

The deterministic baseline runs the original checks on the new side of each hunk and keeps findings anchored to additions. The single-agent baseline reads every eligible hunk once. Fixed review sends the same full context independently to three specialists. Adaptive review changes the roles, token shares and evidence windows. All model arms use Qwen2.5-Coder 1.5B Instruct, Q4_K_M [6], under llama.cpp b13849 [7]. The runs used temperature zero, seed 42, a context length of 8,192 and a ceiling of 24,576 tokens per change.

Each prompt requests one strongest finding. This limits single-agent recall on multi-defect changes. The single agent can generate 384 tokens, each fixed specialist 256, and adaptive reviewers use the variable allowance. The routing control restores all specialists and equal shares. The context control restores full patches. The verification control reuses the adaptive responses with schema and valid ID checks only. Method order rotates by case.

### Scoring and uncertainty

A maximum one-to-one matching pairs predictions with eligible reference intervals in the same file. We pool matched, unmatched and missed counts to obtain precision, recall and F1. Zero denominators return zero. We count all cases, including skips. Paired differences use the same changes. For the real cohort we enumerate all 46,656 resamples of six project clusters, retaining the paired observations within projects. The percentile intervals describe sensitivity to the project mix. A small exploratory study with no prespecified noninferiority margin cannot establish equivalence.

## Results on real pull requests

| Method | TP | FP | FN | Prec. | Recall | F1 | Tokens | Calls | Time (s) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Rules | 0 | 1 | 27 | 0.0% | 0.0% | 0.0% | 0 | 0 | 0.0 |
| Single | 3 | 2 | 24 | 60.0% | 11.1% | 18.8% | 18,911 | 12 | 146.0 |
| Fixed | 3 | 2 | 24 | 60.0% | 11.1% | 18.8% | 55,871 | 36 | 414.9 |
| Adaptive | 2 | 9 | 25 | 18.2% | 7.4% | 10.5% | 37,854 | 30 | 301.0 |
| No routing | 2 | 9 | 25 | 18.2% | 7.4% | 10.5% | 41,349 | 36 | 331.8 |
| No context | 3 | 2 | 24 | 60.0% | 11.1% | 18.8% | 49,088 | 29 | 349.6 |
| No verification | 6 | 22 | 21 | 21.4% | 22.2% | 21.8% | 37,854 | 30 | 301.0 |

> Table 1. Changed-line agreement on 12 PRs. The verification replay reuses adaptive usage. Actual totals were 143 calls and 203,073 tokens.

![Real PR comparison](results/figures/aacr.png)

Adaptive review saved 18,017 tokens, six calls and 113.9 seconds relative to fixed review. Location F1 fell by 8.2 percentage points. Paired 95% project-bootstrap intervals were 18.5% to 40.1% for token savings and -30.0 to +15.7 points for F1 change.

Single review matched fixed review at 18.8% F1 with 18,911 tokens. It located 0.159 references per thousand tokens, compared with 0.054 for fixed and 0.053 for adaptive.

## Results on synthetic patches

| Method | TP | FP | FN | Prec. | Recall | F1 | Tokens | Calls | Time (s) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Rules | 1 | 2 | 7 | 33.3% | 12.5% | 18.2% | 0 | 0 | 0.0 |
| Single | 1 | 10 | 7 | 9.1% | 12.5% | 10.5% | 3,438 | 12 | 40.4 |
| Fixed | 1 | 12 | 7 | 7.7% | 12.5% | 9.5% | 9,423 | 36 | 114.5 |
| Adaptive | 1 | 10 | 7 | 9.1% | 12.5% | 10.5% | 4,455 | 17 | 52.7 |
| No routing | 1 | 12 | 7 | 7.7% | 12.5% | 9.5% | 9,423 | 36 | 108.5 |
| No context | 1 | 10 | 7 | 9.1% | 12.5% | 10.5% | 4,455 | 17 | 51.1 |
| No verification | 1 | 16 | 7 | 5.9% | 12.5% | 8.0% | 4,455 | 17 | 52.7 |

> Table 2. Twelve authored changes, eight labeled locations. The runtime recorded 31,194 input and output tokens across 118 calls. Verification replay reuses adaptive calls.

![Synthetic comparison](results/figures/synthetic.png)

Adaptive review used 52.7% fewer tokens than fixed review and saved 19 calls. All methods located one of eight references. The model located the pagination error. The rules located a hardcoded credential. Full and focused inputs were identical on these short patches, so all token savings against fixed review came from routing and allocation.

The minimum and counter cases illustrate the limits of exact localization. The model recognized the wrong return values but pointed to the function declarations. Both reports counted as false positives and left the labeled lines unmatched. In contrast, a correctly located claim can still misdiagnose the problem, as in the real PRs.

## What the ablations reveal

### Routing and context

Restoring all specialists and equal allocation raised expenditure to 41,349 tokens. Adaptive routing saved 8.5% against that control with the same pooled location counts. The paired token interval was 4.1% to 16.5%. The zero observed F1 difference does not establish equivalence.

Restoring complete hunks raised F1 from 10.5% to 18.8%. One security call in the Svelte context control did not fit its share, despite unused budget in another role. Across all pairs, context selection saved 22.9%. Excluding that incomplete pair, savings were 29.5% and F1 fell by 10.1 points. On vLLM PR 15998, both adaptive calls produced unsupported quotes. With full context the reviewer located the hardcoded dataset split. This suggests that context can affect how the model identifies evidence even when the changed line itself remains visible.

### Evidence checks and interpretation

The adaptive verifier rejected 17 unsupported candidates and two duplicates, and relocated 12 claims. With verification removed, the same calls returned 28 reports instead of 11. The unchecked variant had six location hits and 22 false positives. Verification reduced the number of unmatched reports by 13, but also removed four location hits. The replay makes this comparison independent of model sampling.

A post hoc, single-reviewer audit compared explanations at matched locations with the reference comments. The appendix gives the judgments. Both adaptive hits described different failures. On React PR 33059, the model identified the hook condition but missed the single-hook failure. On Langflow PR 5896, it alleged an omitted ID where the reference concerned exception propagation. The single and fixed reviewers also located a vLLM aggregation problem but claimed a method was absent. The clearest substantive agreement was the dataset setting on vLLM PR 15998. These observations limit the meaning of the location metrics.

### Limitations and conclusion

The sample is small and positive-enriched. Only seven references have human origins. Restricting the labels to those seven yields one adaptive hit and two each for single and fixed. The cohort has no security labels. The study cannot estimate security coverage or rule out training contamination. A single quantized model, one decoding run, a one-finding instruction and an incomplete reference set constrain generalization.

ReviewOpt demonstrates measurable savings relative to fixed multi-agent review. It also shows why a cheaper policy must be evaluated against a single reviewer and why evidence checks need semantic validation. A larger study should prespecify an acceptable recall loss, independently adjudicate candidate defects and compare several models across disjoint projects.

## Audit of matched locations

### How to read the location scores

We compared each distinct report at a matched location to the expert-reviewed reference. The check asked whether the explanation identified the same failure mechanism. Correct component names, shared words and overlapping locations were insufficient. These judgments are exploratory and the automated counts remain unchanged. The review was performed by the assistant preparing this manuscript, with access to the method names and outcomes.

### Verified reports

**React 33059, line 3264.** The reference concerns a form with one state hook whose memoized state may be ignored by the new condition. The adaptive and no-routing reports question the next hook. The single, fixed and no-context reports describe the last hook in a list. Neither explanation identifies the lost state.

**vLLM 15998, line 337.** Single, fixed and no-context review identify an incorrect dataset setting for AIMODataset. The reference concerns a hardcoded training split. This is the strongest agreement, although the report omits the precise setting and consequences.

**vLLM 19756, line 256.** Single, fixed and no-context review allege an undefined method. The reference concerns aggregation of token limits over modalities. The unverified report attributes the issue to a missing implementation. The diagnoses differ.

**Langflow 5896, line 110.** Adaptive and no-routing review cite an omitted flow ID. The reference concerns waiting for asynchronous logging, which can propagate errors and mask the original failure.

### Additional locations in the verification replay

**Svelte 15250, line 51.** The reports discuss argument construction and a nullable callback. The reference addresses interpretation of an AST flag. Both reports occupy the same location and receive at most one location credit.

**Gemini CLI 9177, line 309.** The reports discuss options and error handling. The reference describes a missing setup check. The duplicate location again receives only one credit.

**Ragflow 6691, line 216.** The report discusses adding elements to a set. The reference concerns unstable order after deduplication.

**Langflow 5388, line 190.** The report recognizes a potentially absent proxy field but identifies a different dictionary from the reference. This is partial overlap. On Langflow 5896, line 636, the replay alleges a missing comma where the reference identifies a locking problem.

## References and reproducibility

- [1] Li, Z. et al. (2022). Automating Code Review Activities by Large-Scale Pre-training. [arXiv:2203.09095](https://arxiv.org/abs/2203.09095).
- [2] Tang, X. et al. (2024). CodeAgent: Autonomous Communicative Agents for Code Review. [arXiv:2402.02172](https://arxiv.org/abs/2402.02172).
- [3] Hu, R. et al. (2025). Benchmarking LLMs for Fine-Grained Code Review with Enriched Context in Practice. [arXiv:2511.07017](https://arxiv.org/abs/2511.07017).
- [4] Zhang, L. et al. (2026). AACR-Bench: Evaluating Automatic Code Review with Holistic Repository-Level Context. [arXiv:2601.19494](https://arxiv.org/abs/2601.19494). [Version 2.1 dataset](https://github.com/alibaba/aacr-bench/tree/93c953cb5abf6bebe2c24871fd9a8000c865e84d/dataset/v2.1).
- [5] GitHub. REST API endpoints for pull requests. [List pull request files](https://docs.github.com/en/rest/pulls/pulls#list-pull-requests-files).
- [6] Qwen Team. Qwen2.5-Coder-1.5B-Instruct-GGUF. [Model distribution](https://huggingface.co/Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF).
- [7] ggml-org. llama.cpp. [Build b13849](https://github.com/ggml-org/llama.cpp/releases/tag/b13849). [Server API](https://github.com/ggml-org/llama.cpp/blob/b13849/tools/server/README.md).

### Reproduction record

The study used Node.js 24.7.0 on an Apple Silicon Mac with 8 GiB memory. The exact weight and runtime digests, hardware configuration and startup command appear in the project README. The benchmark retains provider-reported input and output counts, latencies and change-level predictions. It never sends reference comments to the model.

The pinned manifest identifies each PR, its project, base, head, merge base and patch digest. The evaluation script sorts methods by a rotating order, writes a checkpoint after each condition and records a fingerprint of the software. The audit script checks every output location against the reconstructed input, recomputes all scores and verifies CSV parity. The comparison script validates usage totals and computes the paired results without new model calls.

The original repository benchmark is separately reproducible. It scores 120 planted file/category labels across 24 correlated fixtures. Its all-rules F1 of 90.91% and focused-context reduction of 84.20% in expanded mode describe the original rule-specific corpus and candidate JSON payloads. The present results measure a harder task and use actual local inference. Provider mocks are confined to the automated tests.
