import { analyzeFiles, isSupportedFile, shouldIgnoreFile, getLanguage } from './analyzer.js';
import { redactSensitiveText } from './redaction.js';
import { createHttpError } from '../utils/http.js';

// GitHub supplies per-file unified hunks without the file headers. Validate both
// coordinates before exposing any line as evidence, including on truncated patches.
export function parsePatch(patch) {
  const hunks = [];
  let hunk, left, right, remainingLeft, remainingRight;
  const complete = () => remainingLeft === 0 && remainingRight === 0;
  const lines = patch.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n');
  for (const raw of lines) {
    const header = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(.*)$/.exec(raw);
    if (header) {
      if (hunk && !complete()) throw Error('incomplete-hunk');
      left = Number(header[1]);
      right = Number(header[3]);
      remainingLeft = Number(header[2] ?? 1);
      remainingRight = Number(header[4] ?? 1);
      if (![left, right, remainingLeft, remainingRight].every(Number.isSafeInteger) ||
          (remainingLeft && !left) || (remainingRight && !right)) throw Error('invalid-range');
      hunk = { header: raw, lines: [] };
      hunks.push(hunk);
      continue;
    }
    if (!hunk) throw Error('missing-header');
    if (raw === '\\ No newline at end of file') continue;
    const sign = raw[0];
    if (!['+', '-', ' '].includes(sign)) throw Error('invalid-line');
    const line = sign === '-' ? left : right;
    if (sign !== '+') { left++; remainingLeft--; }
    if (sign !== '-') { right++; remainingRight--; }
    if (remainingLeft < 0 || remainingRight < 0 || !Number.isSafeInteger(line)) throw Error('invalid-range');
    hunk.lines.push({ sign, line, text: raw.slice(1) });
  }
  if (!complete()) throw Error('incomplete-hunk');
  return hunks;
}

export function prepareDiff(files) {
  const accepted = [], skipped = [];
  let bytes = 0;
  for (const file of files) {
    const path = file.filename;
    if (typeof path !== 'string' || !path || /[\x00-\x1f]/.test(path)) throw createHttpError(422, 'Invalid file path.');
    const size = typeof file.patch === 'string' ? Buffer.byteLength(file.patch) : 0;
    let reason;
    if (!isSupportedFile(path) || shouldIgnoreFile('/' + path)) reason = 'out-of-scope';
    else if (!size) reason = 'missing-patch';
    else if (size > 65536 || bytes + size > 262144) reason = 'size-limit';
    if (!reason) {
      try {
        const hunks = parsePatch(file.patch);
        const lines = hunks.flatMap(h => h.lines);
        const added = lines.filter(l => l.sign === '+').length;
        const removed = lines.filter(l => l.sign === '-').length;
        if (added !== file.additions || removed !== file.deletions || !added) throw Error('incomplete-patch');
        bytes += size;
        accepted.push({ path, size, language: getLanguage(path), hunks, added, removed });
        continue;
      } catch {
        reason = 'incomplete-or-deletion-only';
      }
    }
    skipped.push({ path, reason });
  }
  if (!accepted.length) throw createHttpError(422, 'No complete supported source patches with added lines.');
  let id = 0;
  for (const file of accepted) {
    for (const hunk of file.hunks) {
      for (const line of hunk.lines) {
        if (line.sign === '+') line.id = ++id;
        line.evidence = redactSensitiveText(line.text);
      }
    }
  }
  return { files: accepted, skipped, additions: id };
}

export function diffRules(diff) {
  const issues = [];
  for (const file of diff.files) {
    for (const hunk of file.hunks) {
      const lines = hunk.lines.filter(l => l.sign !== '-');
      const content = lines.map(l => l.text).join('\n');
      for (const issue of analyzeFiles([{ path: file.path, content }])) {
        const anchor = lines.slice(issue.lineStart - 1, issue.lineEnd).find(l => l.sign === '+');
        if (!anchor) continue;
        const first = lines[0].line;
        const snippet = issue.snippet.replace(/^\s*(\d+) \|/gm, (_, n) => String(first + Number(n) - 1) + ' |');
        issues.push({ ...issue, id: issue.id + '-' + anchor.line, snippet,
          lineStart: anchor.line, lineEnd: lines[issue.lineEnd - 1].line });
      }
    }
  }
  return issues;
}
