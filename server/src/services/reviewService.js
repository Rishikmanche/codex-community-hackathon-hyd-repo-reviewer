import { randomUUID } from 'node:crypto';
import {
  analyzeFiles,
  calculateRepoScore,
  createNarrativeSummary,
  selectImportantFiles,
  sortIssues,
  summarizeIssues,
} from './analyzer.js';
import { enhanceIssuesWithAi } from './aiService.js';
import { fetchRepositoryFiles, getRepositoryManifest } from './githubService.js';
import { saveAnalysis } from '../utils/database.js';
import { createHttpError } from '../utils/http.js';

const SELECTION_STRATEGY = [
  'Preferred JavaScript, TypeScript, and Python source files.',
  'Boosted files inside src/, api/, and lib/.',
  'Boosted likely entry points such as index, main, app, and router files.',
];

export async function analyzeRepository(repoUrl) {
  const startedAt = Date.now();
  const { metadata, files } = await getRepositoryManifest(repoUrl);
  const selectedFiles = selectImportantFiles(files);

  if (selectedFiles.length === 0) {
    throw createHttpError(
      422,
      'No supported .js, .ts, .tsx, or .py files were found in src/, api/, or lib/-style paths.',
    );
  }

  const fetchedFiles = await fetchRepositoryFiles(metadata, selectedFiles);

  if (fetchedFiles.length === 0) {
    throw createHttpError(422, 'GitHub returned the file list, but the selected files could not be read.');
  }

  const ruleIssues = analyzeFiles(fetchedFiles);
  const ruleSummary = summarizeIssues(ruleIssues);
  const aiReview = await enhanceIssuesWithAi({
    repo: metadata,
    summary: ruleSummary,
    issues: ruleIssues,
  });

  const issues = sortIssues(aiReview.issues);
  const summary = summarizeIssues(issues);
  const score = calculateRepoScore(summary);

  const result = {
    id: randomUUID(),
    repo: {
      owner: metadata.owner,
      name: metadata.repo,
      fullName: metadata.fullName,
      branch: metadata.branch,
      description: metadata.description,
      stars: metadata.stars,
      url: metadata.url,
    },
    summary,
    score,
    reviewSummary: aiReview.summaryText || createNarrativeSummary(metadata.fullName, summary, issues),
    selection: {
      totalRepositoryFiles: files.length,
      selectedFiles: selectedFiles.map((file) => ({
        path: file.path,
        score: file.score,
        language: file.language,
      })),
      strategy: SELECTION_STRATEGY,
    },
    analyzedFiles: fetchedFiles.map((file) => ({
      path: file.path,
      language: selectedFiles.find((selected) => selected.path === file.path)?.language || 'Unknown',
      size: file.size,
      sha: file.sha,
    })),
    issues,
    ai: {
      mode: aiReview.mode,
      model: aiReview.model,
    },
    generatedAt: new Date().toISOString(),
    durationMs: Date.now() - startedAt,
  };

  saveAnalysis(result);
  return result;
}
