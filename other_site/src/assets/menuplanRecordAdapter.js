/**
 * Menu Plan Record Adapter (scoped)
 * Isolates Airtable field naming from rest of UI logic.
 * Keeps minimal surface needed right now; can be generalized later.
 */
(function(global){
  const FIELD_MAP = {
    meal: {
      id: 'id', // passthrough
      name: 'Name',
      timeslot: 'Timeslot',
      cook: 'Cook'
    },
    ingredient: {
      id: 'id',
      name: 'Name',
      category: 'Category'
    }
  };

  function toMealDomain(record){
    if(!record) return null;
    const f = record.fields || {};
    return {
      id: record.id,
      name: f[FIELD_MAP.meal.name] || '',
      timeslotIds: normalizeIdArray(f[FIELD_MAP.meal.timeslot]),
      cookIds: normalizeIdArray(f[FIELD_MAP.meal.cook])
    };
  }

  function toIngredientDomain(record){
    if(!record) return null;
    const f = record.fields || {};
    return {
      id: record.id,
      name: f[FIELD_MAP.ingredient.name] || '',
      category: f[FIELD_MAP.ingredient.category] || ''
    };
  }

  function normalizeIdArray(v){
    if(!v) return [];
    if(Array.isArray(v)) return v.map(String);
    return [String(v)];
  }

  // Build minimal patch for meal update from domain object deltas
  function buildMealPatch(prevDomain, nextDomain){
    const patch = {};
    if(!prevDomain || prevDomain.name !== nextDomain.name){
      patch[FIELD_MAP.meal.name] = nextDomain.name;
    }
    if(prevDomain && arraysEqual(prevDomain.timeslotIds, nextDomain.timeslotIds) === false){
      patch[FIELD_MAP.meal.timeslot] = nextDomain.timeslotIds;
    }
    if(prevDomain && arraysEqual(prevDomain.cookIds, nextDomain.cookIds) === false){
      patch[FIELD_MAP.meal.cook] = nextDomain.cookIds;
    }
    return patch;
  }

  function arraysEqual(a,b){
    if(a===b) return true; if(!a||!b) return false; if(a.length!==b.length) return false;
    for(let i=0;i<a.length;i++){ if(a[i]!==b[i]) return false; }
    return true;
  }

  global.MenuPlanRecordAdapter = {
    toMealDomain,
    toIngredientDomain,
    buildMealPatch
  };
})(window);
