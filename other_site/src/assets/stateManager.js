// Centralized StateManager for menu plan and related editable entities
// Incremental integration: wraps existing menuPlanState usages without breaking current flows.
(function(global){
  class StateManager {
    constructor() {
      this.initialValues = {};      // key -> initial value
      this.currentValues = {};      // key -> current value (optional tracking)
      this.dirtyKeys = new Set();   // set of dirty field keys
      this.pending = {              // structured pending operations
        additions: {},             // category -> { parentId -> [items] }
        removals: {},              // category -> { parentId -> [ids or names] }
        bulkRemovals: {},          // category -> Set(parentId) for remove-all semantics
      };
    }

    // Field value tracking
    registerField(key, value) {
      if (!(key in this.initialValues)) {
        this.initialValues[key] = value;
      }
      this.currentValues[key] = value;
    }

    updateField(key, newValue) {
      this.currentValues[key] = newValue;
      const initial = this.initialValues[key];
      if (initial === undefined) {
        // treat unknown initial as newly registered
        this.initialValues[key] = newValue;
        this.dirtyKeys.delete(key);
        return false;
      }
      if (this._valuesDiffer(initial, newValue)) {
        this.dirtyKeys.add(key);
        return true;
      } else {
        this.dirtyKeys.delete(key);
        return false;
      }
    }

    markDirty(key) {
      this.dirtyKeys.add(key);
    }

    clearDirty(key){
      this.dirtyKeys.delete(key);
    }

    anyDirty() {
      return this.dirtyKeys.size > 0;
    }

    dirtyKeysArray() {
      return Array.from(this.dirtyKeys);
    }

    snapshotNewInitials(keys) {
      // if keys omitted, snapshot all currently registered dirty keys
      const target = keys && keys.length ? keys : this.dirtyKeysArray();
      target.forEach(k => {
        this.initialValues[k] = this.currentValues[k];
        this.dirtyKeys.delete(k);
      });
    }

    resetAll() {
      this.dirtyKeys.clear();
      // keep initial/current values; caller decides if to purge
      this.pending = { additions: {}, removals: {}, bulkRemovals: {} };
    }

    // Pending operations tracking
    trackAddition(category, parentId, item) {
      if (!this.pending.additions[category]) this.pending.additions[category] = {};
      if (!this.pending.additions[category][parentId]) this.pending.additions[category][parentId] = [];
      this.pending.additions[category][parentId].push(item);
      return this.pending.additions[category][parentId];
    }

    trackRemoval(category, parentId, idOrName) {
      if (!this.pending.removals[category]) this.pending.removals[category] = {};
      if (!this.pending.removals[category][parentId]) this.pending.removals[category][parentId] = [];
      this.pending.removals[category][parentId].push(idOrName);
      return this.pending.removals[category][parentId];
    }

    trackBulkRemoval(category, parentId) {
      if (!this.pending.bulkRemovals[category]) this.pending.bulkRemovals[category] = new Set();
      this.pending.bulkRemovals[category].add(parentId);
      return this.pending.bulkRemovals[category];
    }

    clearRemoval(category, parentId, idOrName){
      const cat = this.pending.removals[category];
      if(!cat) return;
      const arr = cat[parentId];
      if(!arr) return;
      const idx = arr.indexOf(idOrName);
      if(idx>-1) arr.splice(idx,1);
      if(arr.length===0) delete cat[parentId];
      if(Object.keys(cat).length===0) delete this.pending.removals[category];
    }

    clearPendingCategory(category) {
      delete this.pending.additions[category];
      delete this.pending.removals[category];
      delete this.pending.bulkRemovals[category];
    }

    extractAndClearPending() {
      const snapshot = JSON.parse(JSON.stringify({
        additions: this.pending.additions,
        removals: this.pending.removals,
        bulkRemovals: Object.fromEntries(Object.entries(this.pending.bulkRemovals).map(([cat,set]) => [cat, Array.from(set)]))
      }));
      this.pending = { additions: {}, removals: {}, bulkRemovals: {} };
      return snapshot;
    }

    _valuesDiffer(a,b){
      return a !== b;
    }
  }

  global.StateManager = StateManager;
  if (!global.stateManager) {
    global.stateManager = new StateManager();
  }
})(window);
