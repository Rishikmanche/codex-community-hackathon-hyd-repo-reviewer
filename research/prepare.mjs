import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const revision = '93c953cb5abf6bebe2c24871fd9a8000c865e84d';
const datasetHash = '68a15f30e6c5be90ffd4a81444523221bf2972c584ea27a4794152de7993b4d1';
const sha = input => createHash('sha256').update(input).digest('hex');
const dir = fileURLToPath(new URL('./.cache/', import.meta.url));
const projects = {
  'cline/cline': 'Apache-2.0',
  'browser-use/browser-use': 'MIT',
  'sveltejs/svelte': 'MIT',
  'google-gemini/gemini-cli': 'Apache-2.0',
  'infiniflow/ragflow': 'Apache-2.0',
  'facebook/react': 'MIT',
  'vllm-project/vllm': 'Apache-2.0',
  'langflow-ai/langflow': 'MIT',
};

async function download(url, name) {
  const path = join(dir, name);
  if (existsSync(path)) return readFileSync(path);
  const headers = { 'User-Agent': 'ReviewOpt-research' };
  if (url.startsWith('https://api.github.com/') && process.env.GITHUB_TOKEN) {
    headers.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN;
  }
  const options = { headers, redirect: 'manual', signal: AbortSignal.timeout(30000) };
  let res = await fetch(url, options);
  if (res.status === 301 && /^https:\/\/api\.github\.com\/repositories\/\d+\/compare\/[0-9a-f.]+$/.test(res.headers.get('location'))) {
    res = await fetch(res.headers.get('location'), options);
  }
  if (!res.ok) throw new Error(name + ': HTTP ' + res.status);
  const bytes = Buffer.from(await res.arrayBuffer());
  writeFileSync(path, bytes, { flag: 'wx' });
  return bytes;
}

mkdirSync(dir, { recursive: true });
const dataset = await download('https://raw.githubusercontent.com/alibaba/aacr-bench/' + revision +
  '/dataset/v2.1/positive_samples.json', 'aacr.json');
if (sha(dataset) !== datasetHash) throw new Error('Unexpected AACR-Bench revision');
const dev = Object.keys(projects).sort((a, b) => sha(a).localeCompare(sha(b))).slice(0, 2);
const manifest = [];
for (const record of JSON.parse(dataset)) {
  const [, repo, number] = record.githubPrUrl.match(/^https:\/\/github\.com\/([^/]+\/[^/]+)\/pull\/(\d+)$/);
  if (!Object.hasOwn(projects, repo) || record.change_line_count > 200) continue;
  const base = record.source_commit;
  const head = record.target_commit;
  const id = repo.replace('/', '-') + '-' + number;
  const split = dev.includes(repo) ? 'dev' : 'test';
  const url = 'https://api.github.com/repos/' + repo + '/compare/' + base + '...' + head;
  const result = await download(url, id + '.json');
  const comparison = JSON.parse(result);
  if (comparison.base_commit?.sha !== base || comparison.commits?.at(-1)?.sha !== head ||
      comparison.files?.length >= 300 || !comparison.files?.length) {
    throw new Error('Unverified comparison: ' + id);
  }
  const files = comparison.files.map(({filename, status, patch, additions, deletions}) =>
    ({filename, status, patch, additions, deletions}));
  const row = { id, repo, number, split, license: projects[repo], base, head,
    mergeBase: comparison.merge_base_commit.sha, hash: sha(JSON.stringify(files)) };
  manifest.push(row);
  console.log(split, id, files.length, 'files,', files.reduce((n,f) => n + f.additions + f.deletions, 0), 'changes');
}
const output = JSON.stringify({revision, datasetHash, cases: manifest}, null, 2) + '\n';
const path = fileURLToPath(new URL('./aacr-manifest.json', import.meta.url));
if (existsSync(path) && readFileSync(path, 'utf8') !== output) throw new Error('Diffs differ from pinned manifest');
if (!existsSync(path)) writeFileSync(path, output, { flag: 'wx' });
