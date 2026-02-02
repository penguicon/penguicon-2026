// MenuPlan API client with timeouts, retries, and consistent error handling.
// Loaded directly on the /menuplan page via a script tag.
(function(global){
  const DEFAULTS = { timeout: 30000, retries: 2, retryDelayBase: 500 };

  function sleep(ms){ return new Promise(r=>setTimeout(r,ms)); }
  function shouldRetry(status, err){
    if (err && err.name === 'AbortError') return true;
    if (status == null) return false;
    return status === 429 || (status >= 500 && status < 600);
  }

  async function request(url, options = {}){
    const cfg = { ...DEFAULTS, ...options };
    let lastError = null;
    for(let attempt=0; attempt<=cfg.retries; attempt++){
      const ctrl = new AbortController();
      const toId = setTimeout(()=>ctrl.abort(), cfg.timeout);
      try{
        const resp = await fetch(url, { ...options, signal: ctrl.signal });
        clearTimeout(toId);
        let data = null; try{ data = await resp.json(); }catch(_){ /* ignore non-JSON */ }
        if(!resp.ok){
          const err = new Error((data && (data.error||data.message)) || `Request failed: ${resp.status}`);
          err.status = resp.status; err.payload = data; lastError = err;
          if (attempt < cfg.retries && shouldRetry(resp.status, err)){
            const ra = parseInt(resp.headers.get('retry-after')||'0',10);
            const backoff = ra>0 ? ra*1000 : cfg.retryDelayBase * (attempt+1);
            await sleep(backoff);
            continue;
          }
          throw err;
        }
        return data;
      }catch(e){
        clearTimeout(toId);
        lastError = e;
        if (attempt < cfg.retries && shouldRetry(null, e)){
          await sleep(cfg.retryDelayBase * (attempt+1));
          continue;
        }
        throw e;
      }
    }
    throw lastError || new Error('Unknown request error');
  }

  function get(url, options) { return request(url, { method: 'GET', ...(options||{}) }); }
  function postJSON(url, body, options){
    return request(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(options?.headers||{}) },
      body: JSON.stringify(body || {}),
      ...options,
    });
  }

  const apiClient = {
    getMenuPlan(uid){
      if(!uid) throw new Error('Menu plan access code is required');
      const url = `/.netlify/functions/getMenuPlan?uid=${encodeURIComponent(uid)}`;
      return get(url);
    },
    updateMeal(payload){
      return postJSON('/.netlify/functions/updateMeal', payload);
    },
    createMeal(payload){
      return postJSON('/.netlify/functions/createMeal', payload);
    },
    updateIngredient(payload){
      return postJSON('/.netlify/functions/updateIngredient', payload);
    },
    createIngredient(payload){
      return postJSON('/.netlify/functions/createIngredient', payload);
    },
    deleteIngredient(ingredientId){
      return postJSON('/.netlify/functions/deleteIngredient', { ingredientId });
    },
    deleteMeal(mealId){
      return postJSON('/.netlify/functions/deleteMeal', { mealId });
    }
  };
  global.MenuPlanAPI = apiClient;
})(window);
