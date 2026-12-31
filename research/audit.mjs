import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { aacr, synthetic } from './corpus.mjs';
import { score, aggregate } from './metrics.mjs';

const [dir = 'research/results/aacr'] = process.argv.slice(2);
const { protocol, rows } = JSON.parse(readFileSync(join(dir, 'results.json')));
const examples = (protocol.corpus === 'aacr' ? aacr : synthetic)(protocol.split);
const ids = new Set(examples.map(c => c.id));
const methods = new Set(rows.map(r => r.method));
if (rows.length !== examples.length * methods.size || rows.some(r => !ids.has(r.id))) throw Error('Wrong case set');
const csv = readFileSync(join(dir, 'results.csv'), 'utf8').trimEnd().split('\n');
const fields = csv.shift().split(',');
if (csv.length !== rows.length) throw Error('Wrong CSV size');
for (const [i, row] of rows.entries()) {
  if (fields.map(k => row[k]).join(',') !== csv[i]) throw Error('CSV mismatch: ' + row.id);
  const example = examples.find(e => e.id === row.id);
  const predictions = row.predictions.map(p => ({file: p.file, lineStart: p.line}));
  for (const p of predictions) {
    if (!example.diff.files.find(f => f.path === p.file)?.hunks.some(h => h.lines.some(l => l.id && l.line === p.lineStart))) {
      throw Error('Invalid prediction location: ' + row.id);
    }
  }
  const result = score(example.labels, predictions);
  for (const key of Object.keys(result)) {
    if (result[key] !== row[key]) throw Error('Metric mismatch: ' + row.id + ' ' + key);
  }
}
console.log('Verified ' + rows.length + ' rows against inputs, predictions and CSV.');
if (protocol.corpus === 'aacr') {
  const human = rows.map(row => {
    const refs = examples.find(e => e.id === row.id).labels.filter(l => l.humanOrigin);
    return { ...row, ...score(refs, row.predictions.map(p => ({file:p.file,lineStart:p.line}))) };
  });
  for (const m of methods) {
    const {tp,fp,fn} = aggregate(human.filter(r => r.method === m));
    console.log('Human-origin reference sensitivity', m, {tp,fp,fn});
  }
}
