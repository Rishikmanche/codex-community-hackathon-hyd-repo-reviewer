import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { prepareDiff } from '../server/src/services/diff.js';

const load = file => JSON.parse(readFileSync(new URL(file, import.meta.url)));
const sha = value => createHash('sha256').update(value).digest('hex');

export function aacr(split) {
  const manifest = load('./aacr-manifest.json');
  const dataset = readFileSync(new URL('./.cache/aacr.json', import.meta.url));
  if (sha(dataset) !== manifest.datasetHash) throw Error('Wrong AACR-Bench labels');
  const records = JSON.parse(dataset);
  const devProjects = new Set(manifest.cases.filter(c => c.split === 'dev').map(c => c.repo));
  if (manifest.cases.some(c => c.split === 'test' && devProjects.has(c.repo))) throw Error('Project overlap');
  return manifest.cases.filter(c => c.split === split).map(row => {
    const files = load('./.cache/' + row.id + '.json').files.map(({filename, status, patch, additions, deletions}) =>
      ({filename, status, patch, additions, deletions}));
    if (sha(JSON.stringify(files)) !== row.hash) throw Error('Diff changed: ' + row.id);
    const diff = prepareDiff(files);
    const record = records.find(r => r.target_commit === row.head && r.source_commit === row.base &&
      r.githubPrUrl === 'https://github.com/' + row.repo + '/pull/' + row.number);
    const labels = [];
    for (const ref of record.comments) {
      if (ref.side !== 'right' || !['Code Defect', 'Security Vulnerability'].includes(ref.category)) continue;
      const file = diff.files.find(f => f.path === ref.path);
      const lines = file?.hunks.flatMap(h => h.lines)
        .filter(l => l.id && l.line >= ref.from_line && l.line <= ref.to_line).map(l => l.line);
      if (lines?.length) labels.push({ file: ref.path, lines, humanOrigin: !ref.is_ai_comment });
    }
    return { id: row.id, group: row.repo, labels, diff };
  });
}

export function synthetic(split) {
  const cases = load('./synthetic.json');
  if (new Set(cases.map(c => c.id)).size !== cases.length) throw Error('Duplicate case');
  const dev = new Set(cases.filter(c => c.split === 'dev').map(c => c.family));
  if (cases.some(c => c.split === 'test' && dev.has(c.family))) throw Error('Family overlap');
  return cases.filter(c => c.split === split).map(row => {
    const files = row.files.map(({path, before, after}) => ({
      filename: path, additions: after.length, deletions: before.length,
      patch: ['@@ -1,' + before.length + ' +1,' + after.length + ' @@',
        ...before.map(line => '-' + line), ...after.map(line => '+' + line)].join('\n'),
    }));
    const diff = prepareDiff(files);
    const labels = row.labels.map(([file, line]) => {
      if (!diff.files.find(f => f.path === file)?.hunks[0].lines.some(l => l.id && l.line === line)) {
        throw Error('Invalid label: ' + row.id);
      }
      return { file, lines: [line] };
    });
    return { id: row.id, group: row.family, diff, labels };
  });
}
