import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { aggregate } from './metrics.mjs';

const [dir = 'research/runs/aacr-test-local'] = process.argv.slice(2);
const { protocol, rows, summary } = JSON.parse(readFileSync(join(dir, 'results.json')));
const methods = ['rules', 'single', 'fixed', 'adaptive', 'no-routing', 'no-context', 'no-verification'];
const cases = new Map();
for (const row of rows) {
  if (!cases.has(row.id)) cases.set(row.id, {});
  const example = cases.get(row.id);
  if (example[row.method]) throw Error('Repeated row: ' + row.id);
  example[row.method] = row;
}
for (const example of cases.values()) {
  if (methods.some(m => !example[m])) throw Error('Incomplete paired design');
  for (const m of methods) {
    const r = example[m];
    if (r.labels !== example.rules.labels || r.tp + r.fn !== r.labels || r.tp + r.fp !== r.predictions.length ||
        r.tokens !== r.input + r.output || r.tokens > protocol.budget || r.tokens === null) throw Error('Invalid row: ' + r.id);
    if (!r.replay && (r.calls !== r.trace.filter(c => c.called).length ||
        r.tokens !== r.trace.reduce((n, c) => n + (c.input || 0) + (c.output || 0), 0))) {
      throw Error('Inconsistent usage: ' + r.id);
    }
  }
  if (example['no-verification'].tokens !== example.adaptive.tokens || !example['no-verification'].replay) {
    throw Error('Evidence control must reuse adaptive calls');
  }
}
for (const method of methods) {
  const totals = aggregate(rows.filter(r => r.method === method));
  if (JSON.stringify(totals) !== JSON.stringify(summary[method])) throw Error('Aggregate mismatch: ' + method);
}

function difference(examples, control) {
  const a = aggregate(examples.map(e => e.adaptive));
  const b = aggregate(examples.map(e => e[control]));
  return {
    f1Delta: a.f1 - b.f1, recallDelta: a.recall - b.recall, precisionDelta: a.precision - b.precision,
    tokenDelta: a.tokens - b.tokens, savings: b.tokens ? 1 - a.tokens / b.tokens : null,
    callDelta: a.calls - b.calls, latencyDeltaMs: a.latencyMs - b.latencyMs,
  };
}

// Exhaustive resampling of the six project clusters. This avoids Monte Carlo
// variation. With few clusters the percentiles are descriptive sensitivity
// checks and cannot support a population-level noninferiority claim.
function sensitivity(examples, control) {
  const groups = [...new Set(examples.map(e => e.rules.group))].map(g => examples.filter(e => e.rules.group === g));
  if (protocol.corpus !== 'aacr' || groups.length !== 6) return null;
  const f1 = [], savings = [];
  function resample(sample, depth) {
    if (!depth) {
      const d = difference(sample, control);
      f1.push(d.f1Delta);
      if (d.savings !== null) savings.push(d.savings);
      return;
    }
    for (const group of groups) resample(sample.concat(group), depth - 1);
  }
  resample([], groups.length);
  const interval = values => {
    values.sort((a,b) => a-b);
    return values.length ? [.025,.975].map(q => values[Math.floor(q * (values.length - 1))]) : null;
  };
  return { clusters: groups.length, draws: f1.length, f1Delta: interval(f1), savings: interval(savings) };
}
const examples = [...cases.values()];
const comparisons = {};
for (const control of methods.filter(m => m !== 'adaptive')) {
  const complete = examples.filter(e => e[control].complete && e.adaptive.complete);
  comparisons[control] = {
    ...difference(examples, control), sensitivity: sensitivity(examples, control),
    completePairs: complete.length,
    completeOnly: complete.length !== examples.length && complete.length ? difference(complete, control) : null,
    pairs: examples.map(e => ({ id: e.rules.id, ...difference([e], control) })),
  };
}
const physical = rows.filter(r => !r.replay);
const result = {protocol, comparisons, actualCalls: physical.reduce((n,r) => n + r.calls, 0),
  actualTokens: physical.reduce((n,r) => n + r.tokens, 0)};
writeFileSync(join(dir, 'paired.json'), JSON.stringify(result, null, 2) + '\n');
console.log(Object.fromEntries(Object.entries(comparisons).map(([k,{pairs,...v}]) => [k,v])));
