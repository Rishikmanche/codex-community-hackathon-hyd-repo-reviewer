import { mkdirSync, writeFileSync, readFileSync, existsSync, renameSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { aacr, synthetic } from './corpus.mjs';
import { score, aggregate } from './metrics.mjs';
import { localProvider, openAiProvider } from '../server/src/services/providers.js';
import { reviewDiff } from '../server/src/services/reviewer.js';
import { config } from '../server/src/config.js';

const [corpus = 'synthetic', split = 'dev', backend = 'rules', directory = 'research/runs/' + corpus + '-' + split + '-' + backend] = process.argv.slice(2);
if (!['dev','test'].includes(split) || !['aacr','synthetic'].includes(corpus)) throw Error('Invalid dataset or split');
const cases = (corpus === 'aacr' ? aacr : synthetic)(split);
if (!cases.length) throw Error('Empty split');
let provider;
if (backend === 'local') {
  provider = localProvider(Number(process.env.LLAMA_PORT || 18435), process.env.LLAMA_MODEL || 'model.gguf');
} else if (backend === 'openai' && config.allowAi && process.env.REVIEWOPT_PAID_RUN === 'yes') {
  provider = openAiProvider(config.openAiApiKey, config.openAiModel);
} else if (backend !== 'rules') throw Error('Use rules or local. Paid OpenAI runs require explicit opt-in.');
const budget = Number(process.env.REVIEWOPT_BUDGET || 24576);
const modes = provider ? ['rules', 'single', 'fixed', 'adaptive', 'no-routing', 'no-context'] : ['rules'];
const hash = value => createHash('sha256').update(value).digest('hex');
const sources = ['corpus.mjs','metrics.mjs','evaluate.mjs', ...['diff','planner','reviewer','providers','analyzer','context','redaction']
  .map(name => '../server/src/services/' + name + '.js')];
const protocol = { corpus, split, backend, model: provider?.model ?? null, budget,
  software: hash(sources.map(f => readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n')),
  dataset: hash(readFileSync(new URL(corpus === 'aacr' ? 'aacr-manifest.json' : 'synthetic.json', import.meta.url))) };
mkdirSync(directory, { recursive: true });
const checkpoint = join(directory, 'checkpoint.json');
const rows = [];
if (existsSync(checkpoint)) {
  const old = JSON.parse(readFileSync(checkpoint));
  if (JSON.stringify(old.protocol) !== JSON.stringify(protocol)) throw Error('Choose a new output directory for this configuration');
  rows.push(...old.rows);
}
function record(example, review, replay = false) {
  const { trace, usage, issues, mode, complete, latencyMs, complexity, signals } = review;
  const count = field => trace.reduce((n, c) => n + (c[field] ?? 0), 0);
  const row = {
    id: example.id, group: example.group, method: mode, replay,
    labels: example.labels.length, humanOrigin: example.labels.filter(l => l.humanOrigin).length,
    files: example.diff.files.length, skipped: example.diff.skipped.length, additions: example.diff.additions,
    ...score(example.labels, issues), complete, calls: trace.filter(c => c.called).length,
    tokens: usage?.totalTokens ?? null, input: usage?.inputTokens ?? null, output: usage?.outputTokens ?? null,
    latencyMs, unsupported: replay ? 0 : count('unsupported'), duplicates: replay ? 0 : count('duplicates'),
    relocated: replay ? 0 : count('relocated'), complexity, signals,
    predictions: issues.map(({file,lineStart,category,problem}) => ({file,line: lineStart,category,problem})),
    trace: replay ? [] : trace,
  };
  rows.push(row);
  console.log(row.id, mode, row.tp, row.fp, row.fn, row.tokens, row.latencyMs, complete ? 'ok' : 'incomplete');
}
for (const [index, example] of cases.entries()) {
  // Rotate order by example to reduce systematic warm-up effects.
  const order = modes.slice(index % modes.length).concat(modes.slice(0, index % modes.length));
  for (const mode of order) {
    if (rows.some(r => r.id === example.id && r.method === mode)) continue;
    const result = await reviewDiff(example.diff, { provider, budget, mode, compareVerification: mode === 'adaptive' });
    record(example, result);
    if (mode === 'adaptive') record(example, { ...result, mode: 'no-verification', issues: result.unverified }, true);
    writeFileSync(checkpoint + '.tmp', JSON.stringify({protocol,rows}));
    renameSync(checkpoint + '.tmp', checkpoint);
    if (result.trace.some(c => ['provider-error','budget-exceeded'].includes(c.status))) throw Error('Provider failure, stopped run');
  }
}
const methods = [...new Set(rows.map(r => r.method))];
const summary = Object.fromEntries(methods.map(method => [method, aggregate(rows.filter(row => row.method === method))]));
const output = { protocol, summary, rows };
writeFileSync(join(directory, 'results.json'), JSON.stringify(output, null, 2) + '\n');
const fields = Object.keys(rows[0]).filter(k => !['trace','predictions','signals'].includes(k));
const csv = [fields.join(','), ...rows.map(r => fields.map(k => r[k]).join(','))].join('\n') + '\n';
writeFileSync(join(directory, 'results.csv'), csv);
console.log(summary);
