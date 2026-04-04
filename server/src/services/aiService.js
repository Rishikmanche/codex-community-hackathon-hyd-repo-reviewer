import { config } from '../config.js';
import { createNarrativeSummary } from './analyzer.js';

function buildMockResponse(repoName, summary, issues) {
  return {
    mode: 'mock',
    model: null,
    summaryText: createNarrativeSummary(repoName, summary, issues),
    issues,
  };
}

function extractJsonBlock(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');

  if (start === -1 || end === -1 || end <= start) {
    throw new Error('AI response did not include valid JSON.');
  }

  return JSON.parse(text.slice(start, end + 1));
}

export async function enhanceIssuesWithAi({ repo, summary, issues }) {
  if (!config.openAiApiKey || issues.length === 0) {
    return buildMockResponse(repo.fullName, summary, issues);
  }

  const reviewPayload = issues.slice(0, 10).map((issue) => ({
    file: issue.file,
    severity: issue.severity,
    problem: issue.problem,
    explanation: issue.explanation,
    fix: issue.fix,
    snippet: issue.snippet.slice(0, 1200),
  }));

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.openAiApiKey}`,
    },
    body: JSON.stringify({
      model: config.openAiModel,
      temperature: 0.2,
      messages: [
        {
          role: 'system',
          content:
            'You are an experienced staff engineer leaving crisp pull request feedback. Return JSON with keys summaryText and issues. Keep the issues array in the same order and same length as the input. Each issue must include explanation and fix fields that are short, concrete, and reviewer-friendly.',
        },
        {
          role: 'user',
          content: JSON.stringify({
            repo: {
              name: repo.fullName,
              branch: repo.branch,
            },
            summary,
            issues: reviewPayload,
          }),
        },
      ],
    }),
  });

  if (!response.ok) {
    return buildMockResponse(repo.fullName, summary, issues);
  }

  const payload = await response.json();
  const content = payload.choices?.[0]?.message?.content || '';

  try {
    const parsed = extractJsonBlock(content);
    const mergedIssues = issues.map((issue, index) => ({
      ...issue,
      explanation: parsed.issues?.[index]?.explanation || issue.explanation,
      fix: parsed.issues?.[index]?.fix || issue.fix,
      source: 'ai-assisted',
    }));

    return {
      mode: 'openai',
      model: config.openAiModel,
      summaryText:
        parsed.summaryText || createNarrativeSummary(repo.fullName, summary, mergedIssues),
      issues: mergedIssues,
    };
  } catch (error) {
    return buildMockResponse(repo.fullName, summary, issues);
  }
}
