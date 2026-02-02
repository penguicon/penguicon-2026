/**
 * Lightweight Event Bus (scoped, no dependencies)
 * API: on(event, handler), off(event, handler), once(event, handler), emit(event, payload)
 *
 * Designed for incremental adoption (menuplan + future dashboard refactors).
 */
(function(global){
  if(global.EventBus) return; // idempotent

  class TinyEventBus {
    constructor(){ this._handlers = new Map(); }
    on(evt, fn){
      if(!this._handlers.has(evt)) this._handlers.set(evt, new Set());
      this._handlers.get(evt).add(fn);
      return () => this.off(evt, fn);
    }
    once(evt, fn){
      const wrap = (p)=>{ try{ fn(p); } finally { this.off(evt, wrap); } };
      return this.on(evt, wrap);
    }
    off(evt, fn){ const set = this._handlers.get(evt); if(set){ set.delete(fn); if(!set.size) this._handlers.delete(evt); } }
    emit(evt, payload){
      const set = this._handlers.get(evt); if(!set) return;
      // copy to avoid mutation during emit
      [...set].forEach(fn => { try { fn(payload); } catch(e){ console.error('[EventBus] handler error for', evt, e); } });
    }
    clear(){ this._handlers.clear(); }
  }

  global.EventBus = new TinyEventBus();
})(window);
