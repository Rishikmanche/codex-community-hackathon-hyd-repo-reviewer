import { getEncoding } from 'js-tiktoken';
import { redactSensitiveText } from './redaction.js';

const encoding = getEncoding('o200k_base');
export const CONTEXT_ENCODING = 'o200k_base';
export const countTokens = (text) => encoding.encode(String(text)).length;
export const MAX_AI_FINDINGS = 10;

export const sourcePayload = (files) => JSON.stringify({
  files: files.map(({path, content}) => ({path: redactSensitiveText(path), content: redactSensitiveText(content)}))
});

export function issuePayload(repo, summary, issues) {
  return JSON.stringify({
    repo: {name: redactSensitiveText(repo.fullName), branch: redactSensitiveText(repo.branch)},
    summary,
    issues: issues.slice(0, MAX_AI_FINDINGS).map(issue => ({
      id: issue.id,
      file: redactSensitiveText(issue.file),
      severity: issue.severity,
      problem: redactSensitiveText(issue.problem),
      explanation: redactSensitiveText(issue.explanation),
      fix: redactSensitiveText(issue.fix),
      snippet: redactSensitiveText(issue.snippet).slice(0, 1200),
    })),
  });
}

export function contextMetrics(repo, summary, files, issues) {
  const selectedSourceTokens = countTokens(sourcePayload(files));
  const focusedContextTokens = countTokens(issuePayload(repo, summary, issues));
  return {
    encoding: CONTEXT_ENCODING,
    selectedSourceTokens,
    focusedContextTokens,
    reductionPercent: selectedSourceTokens ? Math.round((1 - focusedContextTokens / selectedSourceTokens) * 1000) / 10 : null,
    findingsInContext: Math.min(issues.length, MAX_AI_FINDINGS),
    scope: 'Redacted JSON user-context only; excludes system messages and provider framing. Not billed API tokens.',
  };
}
