/**
 * Debug utility with flag + category filtering.
 * Enable via:
 *   - URL param ?debug=1
 *   - localStorage.setItem('debug','1')
 * Disable via:
 *   - localStorage.removeItem('debug') OR Debug.disable()
 */
(function(w){
  if(w.Debug) return; // idempotent
  const state = {
    enabled: /[?&]debug=1/.test(w.location.search) || w.localStorage.getItem('debug') === '1',
    categories: new Set() // empty => allow all
  };
  function allow(category){ return state.enabled && (state.categories.size === 0 || state.categories.has(category)); }
  function log(category, ...args){ if(allow(category)) console.log(`[${category}]`, ...args); }
  function warn(category, ...args){ if(allow(category)) console.warn(`[${category}]`, ...args); }
  function error(category, ...args){ if(allow(category)) console.error(`[${category}]`, ...args); }
  const api = {
    log, warn, error,
    enable(){ state.enabled = true; w.localStorage.setItem('debug','1'); },
    disable(){ state.enabled = false; w.localStorage.removeItem('debug'); },
    addCategory(c){ state.categories.add(c); },
    removeCategory(c){ state.categories.delete(c); },
    listCategories(){ return Array.from(state.categories); },
    isEnabled(){ return state.enabled; }
  };
  w.Debug = api;
})(window);
