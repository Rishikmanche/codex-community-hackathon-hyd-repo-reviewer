const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
async function post(endpoint, body) {
  let response;
  try {
    response=await fetch(`${API_BASE_URL}/api/${endpoint}`,{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
      signal:AbortSignal.timeout(90000)
    });
  } catch { throw new Error('Review service is unavailable or timed out. Try again.'); }
  const data=await response.json().catch(()=>({}));
  if(!response.ok) throw new Error(data.message||`Review request failed (${response.status}).`);
  return data;
}
export const analyzeRepository=(repoUrl,enableAi=false,expanded=false,tokenBudget)=>post('analyze',{repo_url:repoUrl,enable_ai:enableAi,expanded,token_budget:tokenBudget});
export const analyzeDemo=(expanded=false)=>post('demo',{expanded});
