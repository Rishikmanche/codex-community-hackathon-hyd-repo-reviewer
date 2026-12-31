import crypto from 'node:crypto';
import path from 'node:path';
import { redactSensitiveText } from './redaction.js';

const SUPPORTED_EXTENSIONS = new Set(['.js', '.jsx', '.ts', '.tsx', '.py']);
const PRIORITY_SEGMENTS = ['src/', 'api/', 'lib/'];
const PRIORITY_NAMES = ['index', 'main', 'app', 'server', 'client', 'routes', 'router'];
const IGNORE_SEGMENTS = [
  'node_modules/',
  'dist/',
  'build/',
  'coverage/',
  '__tests__/',
  '/tests/',
  '/test/',
  '/spec/',
  '/fixtures/',
  '/mocks/',
  'vendor/',
  '.min.',
];
const SEVERITY_ORDER = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};
const SEVERITY_WEIGHTS = {
  critical: 28,
  high: 16,
  medium: 7,
  low: 3,
};

export function isSupportedFile(filePath) {
  return SUPPORTED_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

export function shouldIgnoreFile(filePath) {
  return IGNORE_SEGMENTS.some((segment) => filePath.includes(segment));
}

export function getLanguage(filePath) {
  const extension = path.extname(filePath).toLowerCase();

  if (['.js', '.jsx'].includes(extension)) {
    return 'JavaScript';
  }

  if (['.ts', '.tsx'].includes(extension)) {
    return 'TypeScript';
  }

  if (extension === '.py') {
    return 'Python';
  }

  return 'Unknown';
}

function scoreFile(file) {
  const filePath = file.path.toLowerCase();
  const baseName = path.basename(filePath, path.extname(filePath));
  const extension = path.extname(filePath);
  let score = 0;

  if (['.ts', '.tsx'].includes(extension)) {
    score += 16;
  } else if (['.js', '.jsx'].includes(extension)) {
    score += 14;
  } else if (extension === '.py') {
    score += 12;
  }

  if (PRIORITY_SEGMENTS.some((segment) => filePath.includes(segment))) {
    score += 10;
  }

  if (PRIORITY_NAMES.includes(baseName)) {
    score += 8;
  }

  if (filePath.includes('service') || filePath.includes('controller')) {
    score += 4;
  }

  if (filePath.includes('config') || filePath.includes('types')) {
    score -= 2;
  }

  if (file.size > 0 && file.size < 20000) {
    score += 2;
  }

  if (filePath.split('/').length <= 4) {
    score += 2;
  }

  return score;
}

function countBraces(line) {
  const openBraces = (line.match(/{/g) || []).length;
  const closeBraces = (line.match(/}/g) || []).length;
  return openBraces - closeBraces;
}

function getLineFromIndex(content, index) {
  return content.slice(0, index).split(/\r?\n/).length;
}

function buildSnippet(lines, lineStart, lineEnd = lineStart, padding = 3) {
  const start = Math.max(1, lineStart - padding);
  const end = Math.min(lines.length, lineEnd + padding);

  return lines
    .slice(start - 1, end)
    .map((line, index) => `${String(start + index).padStart(3, ' ')} | ${line}`)
    .join('\n');
}

function createIssue({
  file,
  severity,
  problem,
  explanation,
  fix,
  snippet,
  lineStart,
  lineEnd = lineStart,
  category,
}) {
  const signature = `${file}:${problem}:${lineStart}:${lineEnd}`;

  return {
    id: crypto.createHash('sha1').update(signature).digest('hex').slice(0, 12),
    file,
    severity,
    category,
    problem,
    explanation,
    fix,
    snippet: redactSensitiveText(snippet),
    lineStart,
    lineEnd,
    source: 'rule-based',
  };
}

function isJsFunctionStart(line) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('*')) {
    return false;
  }

  if (/^(if|for|while|switch|catch|else|return)\b/.test(trimmed)) {
    return false;
  }

  return (
    /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s+[A-Za-z_$][\w$]*\s*\(/.test(line) ||
    /^\s*(?:export\s+)?(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>\s*\{/.test(
      line,
    ) ||
    /^\s*(?:public\s+|private\s+|protected\s+)?(?:async\s+)?[A-Za-z_$][\w$]*\s*\([^)]*\)\s*\{/.test(line)
  );
}

function extractJsFunctionName(line) {
  const patterns = [
    /function\s+([A-Za-z_$][\w$]*)/,
    /(?:const|let|var)\s+([A-Za-z_$][\w$]*)/,
    /^\s*(?:public\s+|private\s+|protected\s+)?(?:async\s+)?([A-Za-z_$][\w$]*)\s*\(/,
  ];

  for (const pattern of patterns) {
    const match = line.match(pattern);
    if (match) {
      return match[1];
    }
  }

  return 'anonymous';
}

function extractPythonFunctions(lines) {
  const functions = [];

  for (let index = 0; index < lines.length; index += 1) {
    const match = lines[index].match(/^(\s*)def\s+([A-Za-z_][\w]*)\s*\(/);
    if (!match) {
      continue;
    }

    const indent = match[1].length;
    let endIndex = index;

    for (let cursor = index + 1; cursor < lines.length; cursor += 1) {
      const line = lines[cursor];

      if (!line.trim()) {
        endIndex = cursor;
        continue;
      }

      const lineIndent = (line.match(/^(\s*)/) || [''])[0].length;
      if (lineIndent <= indent && /^\s*(def|class)\s+/.test(line)) {
        break;
      }

      if (lineIndent < indent) {
        break;
      }

      endIndex = cursor;
    }

    functions.push({
      name: match[2],
      startLine: index + 1,
      endLine: endIndex + 1,
      length: endIndex - index + 1,
      body: lines.slice(index, endIndex + 1).join('\n'),
    });

    index = endIndex;
  }

  return functions;
}

function extractJsFunctions(lines) {
  const functions = [];

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];

    if (!isJsFunctionStart(line)) {
      continue;
    }

    const initialDepth = countBraces(line);
    if (initialDepth <= 0) {
      continue;
    }

    let braceDepth = initialDepth;
    let endIndex = index;

    for (let cursor = index + 1; cursor < lines.length; cursor += 1) {
      braceDepth += countBraces(lines[cursor]);
      endIndex = cursor;

      if (braceDepth <= 0) {
        break;
      }
    }

    functions.push({
      name: extractJsFunctionName(line),
      startLine: index + 1,
      endLine: endIndex + 1,
      length: endIndex - index + 1,
      body: lines.slice(index, endIndex + 1).join('\n'),
    });

    index = endIndex;
  }

  return functions;
}

function extractFunctions(filePath, lines) {
  return path.extname(filePath).toLowerCase() === '.py'
    ? extractPythonFunctions(lines)
    : extractJsFunctions(lines);
}

function detectConsoleLogs(filePath, content, lines) {
  const matches = [...content.matchAll(/\bconsole\.(?:log|debug|info)\s*\(/g)];

  return matches.slice(0, 4).map((match) => {
    const lineStart = getLineFromIndex(content, match.index || 0);

    return createIssue({
      file: filePath,
      severity: 'medium',
      category: 'debugging',
      problem: 'Debug logging left in a primary code path',
      explanation:
        'Console logging in reviewed code often leaks implementation details and makes production traces noisy.',
      fix: 'Remove the statement or route it through a development-only logger before merging.',
      snippet: buildSnippet(lines, lineStart),
      lineStart,
    });
  });
}

function detectLongFunctions(filePath, functions, lines) {
  return functions
    .filter((entry) => entry.length > 50)
    .slice(0, 3)
    .map((entry) =>
      createIssue({
        file: filePath,
        severity: entry.length >= 80 ? 'high' : 'medium',
        category: 'maintainability',
        problem: `Function "${entry.name}" is doing too much in one block`,
        explanation: `This function spans ${entry.length} lines, which makes it harder to review, test, and safely change.`,
        fix: 'Split the function into smaller helpers around validation, side effects, and return shaping.',
        snippet: buildSnippet(lines, entry.startLine, Math.min(entry.startLine + 10, entry.endLine)),
        lineStart: entry.startLine,
        lineEnd: entry.endLine,
      }),
    );
}

function detectMissingTryCatch(filePath, functions, lines) {
  const isPython = path.extname(filePath).toLowerCase() === '.py';
  const riskyPattern = isPython
    ? /\b(requests\.|urllib\.|subprocess\.|open\(|Path\(|json\.load\()/i
    : /\bawait\b|fetch\(|axios\.|query\(|readFile\(|writeFile\(|exec\(|spawn\(/i;
  const guardPattern = isPython ? /\btry\s*:/ : /\btry\s*\{/;

  return functions
    .filter((entry) => riskyPattern.test(entry.body) && !guardPattern.test(entry.body))
    .slice(0, 3)
    .map((entry) =>
      createIssue({
        file: filePath,
        severity: 'medium',
        category: 'error-handling',
        problem: `Function "${entry.name}" performs risky work without a nearby error boundary`,
        explanation:
          'The code makes async, IO, or parsing calls but does not guard the failure path, so one bad request can crash the flow or hide a useful reviewer hint.',
        fix: isPython
          ? 'Wrap the risky block in try/except and raise or log a clear domain-specific error.'
          : 'Wrap the risky block in try/catch and return a controlled failure path for the caller.',
        snippet: buildSnippet(lines, entry.startLine, Math.min(entry.startLine + 12, entry.endLine)),
        lineStart: entry.startLine,
        lineEnd: entry.endLine,
      }),
    );
}

function detectHardcodedSecrets(filePath, content, lines) {
  const patterns = [
    {
      regex:
        /\b(?:api[_-]?key|secret|token|password|passwd|client[_-]?secret)\b\s*[:=]\s*["'`][A-Za-z0-9_\-+=/]{8,}["'`]/gi,
      problem: 'Potential hardcoded secret in source',
    },
    {
      regex: /\bAKIA[0-9A-Z]{16}\b/g,
      problem: 'Possible AWS access key committed to source',
    },
  ];

  const issues = [];

  for (const pattern of patterns) {
    const matches = [...content.matchAll(pattern.regex)];

    for (const match of matches.slice(0, 2)) {
      const lineStart = getLineFromIndex(content, match.index || 0);

      issues.push(
        createIssue({
          file: filePath,
          severity: 'critical',
          category: 'security',
          problem: pattern.problem,
          explanation:
            'Secrets committed in code are easy to leak through forks, logs, screenshots, and CI artifacts. Reviewers usually block the PR until the value is rotated.',
          fix: 'Move the credential into environment configuration, rotate the exposed value, and reference it via a secrets manager or .env file.',
          snippet: buildSnippet(lines, lineStart),
          lineStart,
        }),
      );
    }
  }

  return issues;
}

function detectBadNaming(filePath, content, lines) {
  const patterns = [
    {
      regex: /\b(?:const|let|var)\s+([A-Za-z_$])\s*=/g,
      label: 'single-letter variable name',
    },
    {
      regex: /\b(?:const|let|var|function)\s+(foo|bar|baz|tmp|temp|thing|stuff)\b/gi,
      label: 'placeholder-style identifier',
    },
    {
      regex: /^\s*([A-Za-z])\s*=/gm,
      label: 'single-letter variable name',
    },
  ];

  const issues = [];

  for (const pattern of patterns) {
    const matches = [...content.matchAll(pattern.regex)];

    for (const match of matches) {
      const identifier = match[1];
      if (!identifier) {
        continue;
      }

      const lineStart = getLineFromIndex(content, match.index || 0);

      issues.push(
        createIssue({
          file: filePath,
          severity: 'low',
          category: 'readability',
          problem: `Identifier "${identifier}" reads like a ${pattern.label}`,
          explanation:
            'Reviewers lose context quickly when names do not communicate purpose, especially inside larger business logic files.',
          fix: 'Rename the identifier so it reflects the domain concept or the exact value being carried.',
          snippet: buildSnippet(lines, lineStart),
          lineStart,
        }),
      );

      if (issues.length >= 2) {
        return issues;
      }
    }
  }

  return issues;
}

function dedupeIssues(issues) {
  const seen = new Set();

  return issues.filter((issue) => {
    const key = `${issue.file}:${issue.problem}:${issue.lineStart}`;
    if (seen.has(key)) {
      return false;
    }

    seen.add(key);
    return true;
  });
}

export function sortIssues(issues) {
  return [...issues].sort((left, right) => {
    const severityDelta = SEVERITY_ORDER[left.severity] - SEVERITY_ORDER[right.severity];
    if (severityDelta !== 0) {
      return severityDelta;
    }

    if (left.file !== right.file) {
      return left.file.localeCompare(right.file);
    }

    return left.lineStart - right.lineStart;
  });
}

export function selectImportantFiles(files, limit = 8) {
  return files
    .filter((file) => isSupportedFile(file.path) && !shouldIgnoreFile(file.path) && file.size <= 65536)
    .map((file) => ({
      ...file,
      score: scoreFile(file),
      language: getLanguage(file.path),
    }))
    .sort((left, right) => right.score - left.score || left.size - right.size || left.path.localeCompare(right.path))
    .slice(0, limit);
}

export function analyzeFiles(files) {
  const issues = [];

  for (const file of files) {
    const lines = file.content.split(/\r?\n/);
    const functions = extractFunctions(file.path, lines);

    issues.push(...detectConsoleLogs(file.path, file.content, lines));
    issues.push(...detectLongFunctions(file.path, functions, lines));
    issues.push(...detectMissingTryCatch(file.path, functions, lines));
    issues.push(...detectHardcodedSecrets(file.path, file.content, lines));
    issues.push(...detectBadNaming(file.path, file.content, lines));
  }

  return sortIssues(dedupeIssues(issues));
}

export function summarizeIssues(issues) {
  return issues.reduce(
    (summary, issue) => {
      summary[issue.severity] += 1;
      return summary;
    },
    {
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
    },
  );
}

export function calculateRepoScore(summary) {
  const penalty =
    summary.critical * SEVERITY_WEIGHTS.critical +
    summary.high * SEVERITY_WEIGHTS.high +
    summary.medium * SEVERITY_WEIGHTS.medium +
    summary.low * SEVERITY_WEIGHTS.low;

  return Math.max(18, Math.min(100, 100 - penalty));
}

export function createNarrativeSummary(repoName, summary, issues) {
  const totalIssues = issues.length;

  if (totalIssues === 0) {
    return `No heuristic findings in the scanned files of ${repoName}. Unscanned files and other defect classes are not assessed.`;
  }

  const highestSeverity =
    summary.critical > 0
      ? 'critical'
      : summary.high > 0
        ? 'high'
        : summary.medium > 0
          ? 'medium'
          : 'low';

  return `Reviewers would likely leave ${totalIssues} comments here, led by ${highestSeverity}-severity concerns around security, resilience, and maintainability in the selected files.`;
}
