const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:4000').replace(/\/+$/, '');
const ANALYZE_URL = `${API_BASE_URL}/api/analyze`;

export async function analyzeRepository(repoUrl) {
  let response;

  try {
    response = await fetch(ANALYZE_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        repo_url: repoUrl,
      }),
    });
  } catch (error) {
    throw new Error('Could not reach the backend API at 127.0.0.1:4000. Make sure `npm run dev` is still running.');
  }

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(payload.message || `Analyze request failed with status ${response.status}.`);
  }

  return payload;
}
