import { randomUUID } from 'node:crypto';
import { getPullRequest } from './githubService.js';
import { prepareDiff } from './diff.js';
import { reviewDiff } from './reviewer.js';
import { localProvider, openAiProvider } from './providers.js';
import { config } from '../config.js';
import { calculateRepoScore, sortIssues, summarizeIssues } from './analyzer.js';
import { createHttpError } from '../utils/http.js';
import { saveAnalysis } from '../utils/database.js';

export async function analyzePull(url, {enableAi, tokenBudget = config.reviewBudget}) {
  const startedAt = Date.now();
  if (!Number.isSafeInteger(tokenBudget) || tokenBudget < 1 || tokenBudget > config.reviewBudget) {
    throw createHttpError(400, 'token_budget must be an integer between 1 and ' + config.reviewBudget + '.');
  }
  let provider;
  if (enableAi && config.allowAi) {
    if (config.llamaPort) provider = localProvider(config.llamaPort, config.llamaModel);
    else if (config.openAiApiKey) provider = openAiProvider(config.openAiApiKey, config.openAiModel);
  }
  const { files, metadata } = await getPullRequest(url);
  const diff = prepareDiff(files);
  const review = await reviewDiff(diff, { mode: provider ? 'adaptive' : 'rules', provider, budget: tokenBudget });
  const { issues, trace, usage, complete, ...details } = review;
  const summary = summarizeIssues(issues);
  const selectedFiles = diff.files.map(({path, language, size, added, removed}) =>
    ({path, language, size, added, removed}));
  const count = (n, noun) => n + ' ' + noun + (n === 1 ? '' : 's');
  const reason = !provider ? (enableAi ? 'not-configured' : 'disabled') : complete ? null : 'incomplete-review';
  return saveAnalysis({
    id: randomUUID(), source: 'github-pr', repo: metadata, summary, score: calculateRepoScore(summary),
    reviewSummary: count(issues.length, 'finding') + ' across ' + count(diff.additions, 'added line') +
      ' in ' + count(diff.files.length, 'file') + '.' +
      (complete ? '' : ' Some reviewers could not complete their analysis.'),
    issues: sortIssues(issues), analyzedFiles: selectedFiles,
    selection: {
      totalRepositoryFiles: files.length, eligibleFiles: selectedFiles.length, readableFiles: selectedFiles.length,
      selectedFiles, skippedSelectedFiles: diff.skipped,
      strategy: ['Review supported source patches with added lines. Exclude incomplete or oversized patches.',
        provider ? 'Route independent reviewers by risk and check evidence against supplied lines.' :
          'Run the original rules on each hunk and anchor findings to added lines.'],
    },
    ai: {mode: provider?.name || 'rules', model: provider?.model ?? null, reason, usage: provider ? usage : null},
    review: { ...details, complete, trace, calls: trace.filter(c => c.called).length },
    generatedAt: new Date().toISOString(), durationMs: Date.now() - startedAt,
  });
}
