// Chip & Select Management Module for Menu Plan
// Extracted from legacy inline logic (Batch A: chip & select extraction)
(function(global){
  const sm = global.stateManager;

  function populateSelectDropdowns(fieldType, availableItems, getLinkedIds, applyPending){
    document.querySelectorAll(`.form-chip-select[data-field="${fieldType}"]`).forEach(select => {
      const mealId = select.dataset.mealId;
      const first = select.firstElementChild;
      select.innerHTML='';
      if(first) select.appendChild(first);
      const linked = getLinkedIds(mealId);
      applyPending(mealId, linked);
      (availableItems||[]).forEach(item=>{
        const idStr = String(item.id);
        if(!linked.has(idStr)){
          const opt = document.createElement('option');
          opt.value = item.id;
          opt.textContent = item.fields.Name || item.fields.Timeslotname || `Unnamed ${fieldType}`;
          select.appendChild(opt);
        }
      });
      select.addEventListener('change', ()=>updateAddButtonState(select));
      updateAddButtonState(select);
    });
  }

  function populateIngredientSelects(){
    populateSelectDropdowns('Ingredients', global.availableIngredients, (mealId)=>{
      const linked = new Set();
      const isCalc = String(mealId) === 'calc-meal';
      if(isCalc){
        // Calculator starts with nothing linked; return empty set
        return linked;
      }
      if(global.menuData?.mealIngredients){
        global.menuData.mealIngredients
          .filter(mi => (mi.fields.Meals||[]).some(id=>String(id)===String(mealId)))
          .forEach(mi => (mi.fields.Ingredients||[]).forEach(id=>linked.add(String(id))));
      }
      return linked;
    }, (mealId, linked)=>{
      const isCalc = String(mealId) === 'calc-meal';
      if(isCalc){
        // Pending state is ignored for calculator
        return;
      }
      const adds = sm.pending.additions.ingredients?.[mealId];
      if(adds) adds.forEach(a=>linked.add(String(a.id)));
      const rems = sm.pending.removals.ingredients?.[mealId];
      if(rems) rems.forEach(name => {
        const ing = global.availableIngredients?.find(i=>i.fields.Name===name);
        if(ing) linked.delete(String(ing.id));
      });
      if (sm.pending.bulkRemovals.ingredients?.has?.(mealId)) linked.clear();
    });
  }
  function populateTimeslotSelects(){
    populateSelectDropdowns('Timeslot', global.availableTimeslots, (mealId)=>{
      const linked = new Set();
      const meal = global.menuData?.meals?.find(m=>m.id===mealId);
      if (meal?.fields?.Timeslot){
        (Array.isArray(meal.fields.Timeslot)? meal.fields.Timeslot:[meal.fields.Timeslot]).forEach(id=>linked.add(String(id)));
      }
      return linked;
    }, (mealId, linked)=>{
      sm.pending.additions.timeslot?.[mealId]?.forEach(a=>linked.add(String(a.id)));
      sm.pending.removals.timeslot?.[mealId]?.forEach(id=>linked.delete(String(id)));
    });
  }
  function populateCookSelects(){
    populateSelectDropdowns('Cook', global.availableCooks, (mealId)=>{
      const linked = new Set();
      const meal = global.menuData?.meals?.find(m=>m.id===mealId);
      if (meal?.fields?.Cook){
        (Array.isArray(meal.fields.Cook)? meal.fields.Cook:[meal.fields.Cook]).forEach(id=>linked.add(String(id)));
      }
      return linked;
    }, (mealId, linked)=>{
      sm.pending.additions.cook?.[mealId]?.forEach(a=>linked.add(String(a.id)));
      sm.pending.removals.cook?.[mealId]?.forEach(id=>linked.delete(String(id)));
    });
  }

  function updateAddButtonState(select){
    const btn = select.parentElement?.querySelector('.form-chip-add-button');
    if(btn) btn.disabled = !(select.value && select.value!=='');
  }

  function setupAddButtonListeners(){
    document.querySelectorAll('.form-chip-select').forEach(sel=>{
      sel.removeEventListener('change', handleSelectChange);
      sel.addEventListener('change', handleSelectChange);
      updateAddButtonState(sel);
    });
    document.querySelectorAll('.form-chip-add-button').forEach(btn=>{
      btn.removeEventListener('click', handleAddButtonClick);
      btn.addEventListener('click', handleAddButtonClick);
    });
  }

  function handleSelectChange(e){ updateAddButtonState(e.target); }

  function handleAddButtonClick(e){
    const btn = e.currentTarget;
    const mealId = btn.dataset.mealId;
    const fieldType = btn.dataset.field;
    const select = btn.parentElement.querySelector('.form-chip-select');
    if(!select || !select.value) return;
    if(fieldType==='Ingredients') addIngredientChip(mealId, select.value);
    else if(fieldType==='Timeslot') addTimeslotChip(mealId, select.value);
    else if(fieldType==='Cook') addCookChip(mealId, select.value);
    select.value='';
    updateAddButtonState(select);
  }

  function addChip(fieldType, mealId, itemId, opts){
    const { availableItems, getItemName, dirtyCheck } = opts;
    const item = availableItems?.find(i=>i.id===itemId);
    if(!item) return;
    const name = getItemName(item);
    const container = document.querySelector(`[data-meal-id="${mealId}"][data-field="${fieldType}"]`);
    if(!container) return;
    container.querySelector('.form-chips-empty')?.remove();
    const chip = document.createElement('div');
    chip.className='form-chip';
    chip.dataset[`${fieldType.toLowerCase()}Id`]=itemId;
    // For ingredients we track by name for removals & dirty diff, so mirror legacy attribute
    if(fieldType==='Ingredients') chip.dataset.ingredientName = name;
    const removeFn = fieldType==='Ingredients' ? `removeIngredientFromMeal('${mealId}','${name}')` : `remove${fieldType}FromMeal('${mealId}','${itemId}')`;
    if(fieldType==='Ingredients'){
      const ing = (global.availableIngredients||[]).find(i=>i.id===itemId);
      const unit = ing?.fields?.Unit || '';
    const inputId = `meal-ppamount-${mealId}-${itemId}`;
  chip.innerHTML = `<span class="form-chip-text">${name}</span><input class="form-chip-qty-input" id="${inputId}" name="${inputId}" data-meal-id="${mealId}" data-ingredient-id="${itemId}" type="number" inputmode="decimal" step="1" min="0" placeholder="0" aria-label="Quantity for ${name}" onchange="markFieldDirty(this)" oninput="markFieldDirty(this)" /><span class="form-chip-unit">${unit}</span><button class="form-chip-remove" onclick="${removeFn}" type="button" title="Remove ingredient">×</button>`;
  // Register initial value for dirty tracking (sync) — DB default is 0
  if(global.stateManager){ global.stateManager.registerField(inputId, '0'); }
    } else {
      chip.innerHTML = `<span class="form-chip-text">${name}</span><button class="form-chip-remove" onclick="${removeFn}" type="button" title="Remove ${fieldType.toLowerCase()}">×</button>`;
    }
    container.appendChild(chip);
    const isCalc = String(mealId) === 'calc-meal';
    if(!isCalc){
      sm.trackAddition(fieldType.toLowerCase(), mealId, { id: itemId, name });
      // Immediately mark dirty for meal-level collections
      if(typeof dirtyCheck === 'function') dirtyCheck(mealId);
      // Also explicitly mark container dirty to ensure visual state & save button toggle
      if(typeof markContainerDirty === 'function') markContainerDirty(fieldType, mealId);
    }
  // Refresh selects so this item is removed from dropdown
  updateSelectsFor(fieldType);
  }

  function addIngredientChip(mealId, id){
    addChip('Ingredients', mealId, id, { availableItems: global.availableIngredients, getItemName: i=>i.fields.Name||'Unnamed Ingredient', dirtyCheck: global.checkIngredientDirtyState });
  }
  function addTimeslotChip(mealId, id){
    addChip('Timeslot', mealId, id, { availableItems: global.availableTimeslots, getItemName: i=>i.fields.Timeslotname||'Unnamed Timeslot', dirtyCheck: global.checkTimeslotDirtyState });
  }
  function addCookChip(mealId, id){
    addChip('Cook', mealId, id, { availableItems: global.availableCooks, getItemName: i=>i.fields.Name||'Unnamed Cook', dirtyCheck: global.checkCookDirtyState });
    markContainerDirty('Cook', mealId);
  }

  function markContainerDirty(fieldType, mealId){
    const container = document.querySelector(`[data-meal-id="${mealId}"][data-field="${fieldType}"]`);
    if(container) container.classList.add('dirty');
    if(sm) sm.markDirty(`meal-${fieldType.toLowerCase()}-${mealId}`);
    if(global.updateSaveButtonVisibility) global.updateSaveButtonVisibility();
  }

  function removeRecordFromMeal(mealId, fieldType, recordId){
    const container = document.querySelector(`[data-meal-id="${mealId}"][data-field="${fieldType}"]`);
    if(!container) return;
    container.querySelector(`[data-record-id="${recordId}"]`)?.remove();
    if(container.children.length===0) container.innerHTML = `<div class="form-chips-empty">No ${fieldType.toLowerCase()}s</div>`;
  sm.trackRemoval(fieldType.toLowerCase(), mealId, recordId);
  if(fieldType==='Timeslot' && global.checkTimeslotDirtyState) global.checkTimeslotDirtyState(mealId);
  else if(fieldType==='Cook' && global.checkCookDirtyState) global.checkCookDirtyState(mealId);
  // Ingredients removal handled separately; refresh selects to re-enable removed item
  updateSelectsFor(fieldType);
  }

  function removeIngredientFromMeal(mealId, ingredientName){
    const container = document.querySelector(`[data-meal-id="${mealId}"][data-field="Ingredients"]`);
    if(!container) return;
    const chipEl = container.querySelector(`[data-ingredient-name="${ingredientName}"]`);
    if(!chipEl) return;
    // Track actual ingredient id for precise backend removal (initialize store)
    try {
      const ingIdReal = chipEl.getAttribute('data-ingredient-id');
      if(ingIdReal){
        if(!window._ingredientRemovalMeta) window._ingredientRemovalMeta = { ingredients: {} };
        if(!window._ingredientRemovalMeta.ingredients[mealId]) window._ingredientRemovalMeta.ingredients[mealId] = [];
        window._ingredientRemovalMeta.ingredients[mealId].push({ name: ingredientName, id: ingIdReal });
      }
    } catch(_e){}
    // Build a placeholder deletion chip
    const placeholder = document.createElement('div');
    placeholder.className = 'form-chip form-chip-deleted';
    placeholder.dataset.placeholderFor = ingredientName;
  // Capture original metadata for accurate restoration
  const inputEl = chipEl.querySelector('input.form-chip-qty-input');
  const unitEl = chipEl.querySelector('.form-chip-unit');
  const ingId = chipEl.getAttribute('data-ingredient-id');
  const amountVal = inputEl ? inputEl.value : '';
  const unitText = unitEl ? unitEl.textContent : '';
  placeholder.dataset.ingredientId = ingId || '';
  placeholder.dataset.amount = amountVal;
  placeholder.dataset.unit = unitText || '';
  placeholder.dataset.wasPersisted = '1'; // indicates original chip existed prior to deletion
  placeholder.innerHTML = `<button type="button" class="form-chip-undo-remove" title="Undo removal" aria-label="Undo removal">↩</button>`;
    // Remove original chip & insert placeholder at same position
    const parent = chipEl.parentElement;
    const refNode = chipEl.nextSibling;
    chipEl.remove();
    parent.insertBefore(placeholder, refNode);
    parent.classList.add('dirty');
    // Wire undo handler
    placeholder.querySelector('.form-chip-undo-remove').addEventListener('click', ()=>{
      const ingNameTrim = ingredientName.trim();
      let ing = (global.availableIngredients||[]).find(i=> (i.fields?.Name||'').trim()===ingNameTrim);
      if(!ing && placeholder.dataset.ingredientId){
        ing = (global.availableIngredients||[]).find(i=> i.id === placeholder.dataset.ingredientId);
      }
      const restoreId = ing ? ing.id : placeholder.dataset.ingredientId;
      sm.clearRemoval?.('ingredients', mealId, ingredientName);
      // Remove tracked removal meta entry for this name/id
      try {
        if(window._ingredientRemovalMeta?.ingredients?.[mealId]){
          window._ingredientRemovalMeta.ingredients[mealId] = window._ingredientRemovalMeta.ingredients[mealId].filter(e=> !(e.name===ingredientName && (!restoreId || e.id===restoreId)));
          if(window._ingredientRemovalMeta.ingredients[mealId].length===0) delete window._ingredientRemovalMeta.ingredients[mealId];
        }
      } catch(_e){}
      if(restoreId){
        const chip = document.createElement('div');
        chip.className='form-chip';
        chip.dataset.ingredientId = restoreId;
        chip.dataset.ingredientName = ingredientName;
        const unit = placeholder.dataset.unit || (ing?.fields?.Unit||'');
        const amount = placeholder.dataset.amount || '';
        const inputId = `meal-ppamount-${mealId}-${restoreId}`;
        chip.innerHTML = `<span class="form-chip-text">${ingredientName}</span><input class="form-chip-qty-input" id="${inputId}" name="${inputId}" data-meal-id="${mealId}" data-ingredient-id="${restoreId}" type="number" inputmode="decimal" step="1" min="0" placeholder="0" aria-label="Quantity for ${ingredientName}" value="${amount}" onchange="markFieldDirty(this)" oninput="markFieldDirty(this)" /><span class="form-chip-unit">${unit}</span><button class="form-chip-remove" onclick="removeIngredientFromMeal('${mealId}','${ingredientName}')" type="button" title="Remove ingredient">×</button>`;
        container.insertBefore(chip, placeholder);
        // Register or update state manager values without counting as new addition
        if(sm){
          const key = inputId;
          const numeric = amount === '' ? 0 : parseFloat(amount);
          if(sm.initialValues[key] === undefined){
            sm.initialValues[key] = numeric;
            sm.currentValues[key] = numeric;
            sm.dirtyKeys.delete(key);
          } else {
            sm.currentValues[key] = numeric;
            if(sm.initialValues[key] !== numeric){ sm.dirtyKeys.add(key); } else { sm.dirtyKeys.delete(key); }
          }
        }
      }
      placeholder.remove();
      updateSelectsFor('Ingredients');
      if(global.checkIngredientDirtyState) global.checkIngredientDirtyState(mealId);
      const hasPlaceholders = container.querySelector('.form-chip-deleted');
      const pendingRemovals = sm.pending.removals?.ingredients && sm.pending.removals.ingredients[mealId] && sm.pending.removals.ingredients[mealId].length>0;
      if(!hasPlaceholders && !pendingRemovals){ container.classList.remove('dirty'); }
    });
    // If container becomes effectively empty (only placeholders), keep placeholders visible; do not show 'No ingredients'
    // Clear any per-person amount dirty key for this meal/ingredient
    try {
      const ing = (global.availableIngredients||[]).find(i=> (i.fields?.Name||'')===ingredientName);
      if(ing && global.stateManager){
        const key = `meal-ppamount-${mealId}-${ing.id}`;
        if(global.stateManager.dirtyKeys?.has?.(key)) global.stateManager.clearDirty(key);
      }
    } catch(_){}
  const isCalc = String(mealId) === 'calc-meal';
  if(!isCalc){
    sm.trackRemoval('ingredients', mealId, ingredientName);
    if(global.checkIngredientDirtyState) global.checkIngredientDirtyState(mealId);
  }
  // Repopulate so ingredient becomes selectable again
  updateSelectsFor('Ingredients');
  }

  function removeAllIngredientsFromMeal(mealId){
    const isCalc = String(mealId) === 'calc-meal';
    if(!isCalc){
      if(!confirm('Remove all ingredients from this meal?')) return;
      sm.trackBulkRemoval('ingredients', mealId);
      if(sm) sm.markDirty(`meal-remove-ingredients-${mealId}`);
    }
    const container = document.querySelector(`[data-meal-id="${mealId}"][data-field="Ingredients"]`);
    if(container) container.innerHTML = '<div class="form-chips-empty">No ingredients</div>';
    // Clear any per-person amount dirty keys for this meal
    try {
      if(global.stateManager && global.stateManager.dirtyKeys){
        const keys = Array.from(global.stateManager.dirtyKeys).filter(k=>k.startsWith(`meal-ppamount-${mealId}-`));
        keys.forEach(k=> global.stateManager.clearDirty(k));
      }
    } catch(_){}
  if(!isCalc && global.checkIngredientDirtyState) global.checkIngredientDirtyState(mealId);
  updateSelectsFor('Ingredients');
  }

  function updateSelectsFor(fieldType){
    if(fieldType==='Ingredients') populateIngredientSelects();
    else if(fieldType==='Timeslot') populateTimeslotSelects();
    else if(fieldType==='Cook') populateCookSelects();
  }

  // Expose public API
  global.MenuPlanChips = {
    populateIngredientSelects,
    populateTimeslotSelects,
    populateCookSelects,
    setupAddButtonListeners,
    removeRecordFromMeal,
    removeIngredientFromMeal,
    removeAllIngredientsFromMeal,
    removeTimeslotFromMeal: (mealId,id)=>removeRecordFromMeal(mealId,'Timeslot',id),
    removeCookFromMeal: (mealId,id)=>removeRecordFromMeal(mealId,'Cook',id)
  };

  // Backwards-compatible globals used by inline onclick attributes
  global.populateIngredientSelects = populateIngredientSelects;
  global.populateTimeslotSelects = populateTimeslotSelects;
  global.populateCookSelects = populateCookSelects;
  global.setupAddButtonListeners = setupAddButtonListeners;
  global.removeRecordFromMeal = removeRecordFromMeal;
  global.removeIngredientFromMeal = removeIngredientFromMeal;
  global.removeAllIngredientsFromMeal = removeAllIngredientsFromMeal;
  global.removeTimeslotFromMeal = (mealId,id)=>removeRecordFromMeal(mealId,'Timeslot',id);
  global.removeCookFromMeal = (mealId,id)=>removeRecordFromMeal(mealId,'Cook',id);
})(window);
