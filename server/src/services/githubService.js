import { config } from '../config.js';
import { createHttpError } from '../utils/http.js';

const GITHUB_API_BASE = 'https://api.github.com';

function buildHeaders() {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'pr-review-simulator',
  };

  if (config.githubToken) {
    headers.Authorization = `Bearer ${config.githubToken}`;
  }

  return headers;
}

function toApiPath(repoFilePath) {
  return encodeURIComponent(repoFilePath).replace(/%2F/g, '/');
}

export function parseGitHubUrl(repoUrl) {
  let url;

  try {
    url = new URL(repoUrl.trim());
  } catch (error) {
    throw createHttpError(400, 'Please enter a valid GitHub repository URL.');
  }

  if (!['github.com', 'www.github.com'].includes(url.hostname)) {
    throw createHttpError(400, 'Only public github.com repository URLs are supported.');
  }

  const segments = url.pathname
    .replace(/\/+$/, '')
    .replace(/\.git$/, '')
    .split('/')
    .filter(Boolean);

  if (segments.length < 2) {
    throw createHttpError(400, 'Repository URL must include both owner and repo name.');
  }

  const [owner, repo, marker, branch] = segments;

  return {
    owner,
    repo,
    branchFromUrl: marker === 'tree' ? branch || null : null,
    normalizedUrl: `https://github.com/${owner}/${repo}`,
  };
}

async function githubRequest(pathname) {
  const response = await fetch(`${GITHUB_API_BASE}${pathname}`, {
    headers: buildHeaders(),
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    const details = payload?.message || 'GitHub API request failed.';

    if (/rate limit exceeded/i.test(details)) {
      throw createHttpError(
        429,
        'GitHub API rate limit exceeded. Add GITHUB_TOKEN to server/.env for a smoother demo.',
        details,
      );
    }

    throw createHttpError(response.status, details);
  }

  return response.json();
}

export async function getRepositoryManifest(repoUrl) {
  const parsed = parseGitHubUrl(repoUrl);
  const repoData = await githubRequest(`/repos/${parsed.owner}/${parsed.repo}`);
  const branch = parsed.branchFromUrl || repoData.default_branch;

  const treeData = await githubRequest(
    `/repos/${parsed.owner}/${parsed.repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
  );

  const files = (treeData.tree || [])
    .filter((item) => item.type === 'blob')
    .map((item) => ({
      path: item.path,
      size: item.size || 0,
      sha: item.sha,
      url: item.url,
    }));

  return {
    metadata: {
      owner: parsed.owner,
      repo: parsed.repo,
      fullName: repoData.full_name,
      branch,
      description: repoData.description || '',
      stars: repoData.stargazers_count || 0,
      url: parsed.normalizedUrl,
    },
    files,
  };
}

export async function fetchRepositoryFiles(metadata, selectedFiles) {
  const responses = await Promise.all(
    selectedFiles.map(async (file) => {
      const filePath = toApiPath(file.path);

      try {
        const payload = await githubRequest(
          `/repos/${metadata.owner}/${metadata.repo}/contents/${filePath}?ref=${encodeURIComponent(
            metadata.branch,
          )}`,
        );

        let content = '';
        if (payload.content) {
          content = Buffer.from(payload.content, payload.encoding || 'base64').toString('utf8');
        } else if (payload.download_url) {
          const rawResponse = await fetch(payload.download_url, { headers: buildHeaders() });
          content = await rawResponse.text();
        }

        return {
          path: file.path,
          size: file.size,
          sha: payload.sha || file.sha,
          content,
        };
      } catch (error) {
        return {
          path: file.path,
          size: file.size,
          sha: file.sha,
          content: '',
          error: error.message,
        };
      }
    }),
  );

  return responses.filter((file) => file.content.trim().length > 0);
}
