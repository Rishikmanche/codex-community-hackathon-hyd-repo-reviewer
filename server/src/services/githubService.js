import { config } from '../config.js';
import { createHttpError } from '../utils/http.js';

const API = 'https://api.github.com';
const MAX_BYTES = 65536;
const part = encodeURIComponent;
const NAME = /^[A-Za-z0-9_.-]{1,100}$/;

export function parseGitHubUrl(repoUrl) {
  let url;
  try { if (typeof repoUrl !== 'string' || repoUrl.length > 400) throw Error(); url = new URL(repoUrl.trim()); }
  catch { throw createHttpError(400,'Enter a valid GitHub repository URL.'); }
  if (url.protocol !== 'https:' || !['github.com','www.github.com'].includes(url.hostname) || url.username || url.password || url.port)
    throw createHttpError(400,'Only HTTPS public github.com repository URLs are supported.');
  const segments = url.pathname.split('/').filter(Boolean);
  const [owner, rawRepo, marker, ...branchParts] = segments;
  const repo = rawRepo?.replace(/\.git$/,'');
  if (!NAME.test(owner??'') || !NAME.test(repo??'') || [owner,repo].some(x=>x==='.'||x==='..') ||
      (segments.length > 2 && (marker !== 'tree' || branchParts.length === 0)))
    throw createHttpError(400,'Use a repository, /tree/branch or /pull/number URL.');
  let branch = null;
  try { branch = branchParts.length ? decodeURIComponent(branchParts.join('/')) : null; }
  catch { throw createHttpError(400,'Invalid branch.'); }
  if (branch && (branch.length > 160 || /[\u0000-\u001f\u007f]/.test(branch))) throw createHttpError(400,'Invalid branch.');
  return {owner,repo,branchFromUrl:branch,normalizedUrl:`https://github.com/${owner}/${repo}`};
}

async function githubRequest(pathname, fetchImpl = fetch) {
  const headers = {Accept:'application/vnd.github+json','User-Agent':'ReviewOpt'};
  if (config.githubToken) headers.Authorization = `Bearer ${config.githubToken}`;
  let response;
  const options = {headers, signal:AbortSignal.timeout(12000), redirect:'manual'};
  try {
    response = await fetchImpl(API + pathname, options);
    // A renamed repository may redirect to its stable numeric GitHub ID.
    // Keep the same resource suffix and never forward credentials off host.
    if (response.status === 301) {
      const location = response.headers.get('location');
      const suffix = pathname.replace(/^\/repos\/[^/]+\/[^/]+/, '');
      const target = location?.match(/^https:\/\/api\.github\.com\/repositories\/\d+(.*)$/);
      if (target && target[1] === suffix) response = await fetchImpl(location, options);
    }
  }
  catch { throw createHttpError(502,'GitHub request failed or timed out. Try again.'); }
  if (!response.ok) {
    if (response.status === 429 || (response.status===403 && response.headers?.get('x-ratelimit-remaining')==='0'))
      throw createHttpError(429,'GitHub rate limit reached. Try later or configure a server-side read-only token.');
    if ([403,404].includes(response.status)) throw createHttpError(404,'Repository, branch, or file is unavailable publicly.');
    throw createHttpError(502,'GitHub returned an unexpected response.');
  }
  return response.json();
}

export function parsePullUrl(value) {
  if (typeof value !== 'string' || value.length > 400) return null;
  const match = value.trim().match(/^https:\/\/(?:www\.)?github\.com\/([\w.-]+\/[\w.-]+)\/pull\/([1-9]\d{0,9})\/?(?:[?#].*)?$/i);
  if (!match) return null;
  const parsed = parseGitHubUrl('https://github.com/' + match[1]);
  const number = Number(match[2]);
  return { ...parsed, number, normalizedUrl: parsed.normalizedUrl + '/pull/' + number };
}

export async function getPullRequest(url, fetchImpl = fetch) {
  const parsed = parsePullUrl(url);
  if (!parsed) throw createHttpError(400, 'Enter a public GitHub pull request URL.');
  const prefix = '/repos/' + parsed.owner + '/' + parsed.repo;
  const repo = await githubRequest(prefix, fetchImpl);
  if (repo.private || repo.visibility === 'private') throw createHttpError(403, 'Private repositories are not supported.');
  const pull = prefix + '/pulls/' + parsed.number;
  const pr = await githubRequest(pull, fetchImpl);
  const count = pr.changed_files;
  if (!Number.isInteger(count) || count < 1 || count > 200) {
    throw createHttpError(422, 'Review supports pull requests with 1–200 changed files.');
  }
  if (![pr.head?.sha, pr.base?.sha].every(sha => /^[a-f0-9]{40}$/i.test(sha))) {
    throw createHttpError(502, 'GitHub did not return both PR revisions.');
  }
  const files = [];
  for (let page = 1; page <= Math.ceil(count / 100); page++) {
    const batch = await githubRequest(pull + '/files?per_page=100&page=' + page, fetchImpl);
    if (!Array.isArray(batch)) throw createHttpError(502, 'Invalid GitHub file list.');
    files.push(...batch);
  }
  const check = await githubRequest(pull, fetchImpl);
  if (files.length !== count || new Set(files.map(f => f.filename)).size !== count ||
      check.head?.sha !== pr.head.sha || check.base?.sha !== pr.base.sha || check.changed_files !== count) {
    throw createHttpError(409, 'The PR changed during retrieval. Please retry.');
  }
  return { files, metadata: {
    owner: parsed.owner, name: parsed.repo, fullName: repo.full_name + ' #' + parsed.number,
    branch: pr.head.ref, commit: pr.head.sha, baseCommit: pr.base.sha, number: parsed.number,
    description: pr.title, url: parsed.normalizedUrl, stars: repo.stargazers_count || 0,
  } };
}

export async function getRepositoryManifest(repoUrl, fetchImpl = fetch) {
  const parsed = parseGitHubUrl(repoUrl);
  const prefix = `/repos/${part(parsed.owner)}/${part(parsed.repo)}`;
  const repoData = await githubRequest(prefix, fetchImpl);
  if (repoData.private || repoData.visibility === 'private') throw createHttpError(403,'Private repositories are not supported.');
  const branch = parsed.branchFromUrl || repoData.default_branch;
  const commit = await githubRequest(`${prefix}/commits/${part(branch)}`, fetchImpl);
  if (!/^[a-f0-9]{40}$/i.test(commit.sha??'')) throw createHttpError(502,'Unable to resolve commit.');
  const treeData = await githubRequest(`${prefix}/git/trees/${commit.sha}?recursive=1`, fetchImpl);
  if (treeData.truncated) throw createHttpError(422,'Repository tree is too large for this bounded review.');
  return {
    metadata:{owner:parsed.owner,repo:parsed.repo,fullName:repoData.full_name,branch,commit:commit.sha,description:repoData.description||'',stars:repoData.stargazers_count||0,url:parsed.normalizedUrl},
    files:(treeData.tree||[]).filter(item=>item.type==='blob' && ['100644','100755'].includes(item.mode))
      .map(item=>({path:item.path,size:item.size||0,sha:item.sha})),
  };
}

export async function fetchRepositoryFiles(metadata, selectedFiles, fetchImpl=fetch) {
  const prefix=`/repos/${part(metadata.owner)}/${part(metadata.repo)}`;
  const load=async file=>{
    if(file.size>MAX_BYTES || !/^[a-f0-9]{40}$/i.test(file.sha??'')) return {...file,error:'unsupported-file'};
    try {
      const blob=await githubRequest(`${prefix}/git/blobs/${file.sha}`,fetchImpl);
      if(blob.encoding!=='base64' || typeof blob.content!=='string' || blob.content.length>MAX_BYTES*2) return {...file,error:'unsupported-encoding'};
      const buffer=Buffer.from(blob.content,'base64');
      if(buffer.length>MAX_BYTES || buffer.includes(0)) return {...file,error:'unsupported-file'};
      const content=new TextDecoder('utf-8',{fatal:true}).decode(buffer);
      return {...file,content};
    } catch(e) { return {...file,error:e.statusCode===429?'rate-limited':'unavailable'}; }
  };
  const results=[];
  // Limit concurrent calls to avoid overwhelming GitHub and the service.
  for(let i=0;i<Math.min(selectedFiles.length,20);i+=5) results.push(...await Promise.all(selectedFiles.slice(i,Math.min(i+5,20)).map(load)));
  return results;
}
