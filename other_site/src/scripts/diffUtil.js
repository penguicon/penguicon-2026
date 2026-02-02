/**
 * Tiny diff utility for building minimal update payloads (groundwork for optimistic updates).
 * Focus: shallow + optional recursive diff of plain objects; marks removed keys as null (for Airtable clear).
 *
 * Usage:
 *   const { patch, isEmpty } = computeDiff(previousRecord, nextRecord);
 *   if (!isEmpty) api.updateAttendee(accessKey, patch); // send only changes
 *
 * Returned shape:
 *   {
 *     patch: { field: newValue | null (if removed), nested?: {...} },
 *     changedKeys: string[],   // keys whose value changed (including added / removed)
 *     addedKeys: string[],
 *     removedKeys: string[],
 *     isEmpty: boolean
 *   }
 *
 * Notes / Constraints:
 * - Arrays: compared shallowly (length + primitive equality). If different -> whole array replaced in patch.
 * - Objects: if options.deep === true, recurse into plain objects; otherwise replace whole nested object when any change.
 * - Removed keys set to null so Airtable (and similar) can clear fields.
 * - Does NOT attempt structural diffs inside arrays of objects (send full array if any element differs).
 *
 * Options:
 *   {
 *     deep: boolean (default false)         // recurse into nested plain objects
 *     ignoreKeys: string[] (default [])     // keys to ignore entirely
 *     treatEmptyStringAsNull: boolean       // if true, "" vs null considered no change
 *   }
 */

function isPlainObject(v) {
  return Object.prototype.toString.call(v) === '[object Object]';
}

function shallowArrayEqual(a, b) {
  if (a === b) return true;
  if (!Array.isArray(a) || !Array.isArray(b)) return false;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function valuesEqual(a, b, { treatEmptyStringAsNull }) {
  if (treatEmptyStringAsNull) {
    const norm = v => (v === '' ? null : v);
    return norm(a) === norm(b);
  }
  return a === b;
}

function computeDiff(prev, next, options = {}) {
  const {
    deep = false,
    ignoreKeys = [],
    treatEmptyStringAsNull = false
  } = options;

  if (prev === next) {
    return { patch: {}, changedKeys: [], addedKeys: [], removedKeys: [], isEmpty: true };
  }

  const ignoreSet = new Set(ignoreKeys);
  const patch = {};
  const changedKeys = [];
  const addedKeys = [];
  const removedKeys = [];

  const prevKeys = prev && isPlainObject(prev) ? Object.keys(prev) : [];
  const nextKeys = next && isPlainObject(next) ? Object.keys(next) : [];
  const allKeys = new Set([...prevKeys, ...nextKeys]);

  for (const key of allKeys) {
    if (ignoreSet.has(key)) continue;
    const hadPrev = prev && Object.prototype.hasOwnProperty.call(prev, key);
    const hasNext = next && Object.prototype.hasOwnProperty.call(next, key);

    if (!hadPrev && hasNext) {
      // Added
      addedKeys.push(key);
      changedKeys.push(key);
      patch[key] = next[key];
      continue;
    }
    if (hadPrev && !hasNext) {
      // Removed
      removedKeys.push(key);
      changedKeys.push(key);
      patch[key] = null; // clearing
      continue;
    }

    const prevVal = prev[key];
    const nextVal = next[key];

    if (Array.isArray(prevVal) || Array.isArray(nextVal)) {
      if (!shallowArrayEqual(prevVal, nextVal)) {
        patch[key] = nextVal;
        changedKeys.push(key);
      }
      continue;
    }

    if (deep && isPlainObject(prevVal) && isPlainObject(nextVal)) {
      const nested = computeDiff(prevVal, nextVal, options);
      if (!nested.isEmpty) {
        patch[key] = nested.patch; // nested patch
        changedKeys.push(key);
      }
      continue;
    }

    if (!valuesEqual(prevVal, nextVal, { treatEmptyStringAsNull })) {
      patch[key] = nextVal;
      changedKeys.push(key);
    }
  }

  return {
    patch,
    changedKeys,
    addedKeys,
    removedKeys,
    isEmpty: changedKeys.length === 0
  };
}

// Convenience helper: returns patch only
function diff(prev, next, options) {
  return computeDiff(prev, next, options).patch;
}

// Export (CommonJS + browser global)
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { computeDiff, diff };
} else {
  window.DiffUtil = { computeDiff, diff };
}
