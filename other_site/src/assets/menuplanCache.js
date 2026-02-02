/**
 * MenuPlanCache - tiny in-memory cache with per-UID entries + invalidation helpers.
 * Strategy: stale-while-revalidate (optional background refresh) kept simple.
 */
(function(w){
  if(w.MenuPlanCache) return; // idempotent
  const PREFIX = 'menuplan:';
  const store = new Map(); // key -> { data, ts }
  const DEFAULT_MAX_AGE = 2 * 60 * 1000; // 2 minutes

  function key(uid){ return PREFIX + uid; }

  function get(uid, maxAge = DEFAULT_MAX_AGE){
    const entry = store.get(key(uid));
    if(!entry) return null;
    if(Date.now() - entry.ts > maxAge){
      store.delete(key(uid));
      return null;
    }
    return entry.data;
  }

  function set(uid, data){
    store.set(key(uid), { data, ts: Date.now() });
  }

  function invalidate(uid){ if(uid) store.delete(key(uid)); }
  function invalidateAll(){
    for(const k of store.keys()){
      if(k.startsWith(PREFIX)) store.delete(k);
    }
  }

  w.MenuPlanCache = { get, set, invalidate, invalidateAll, _store: store };
})(window);
