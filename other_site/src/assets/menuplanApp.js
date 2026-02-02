// Menu Plan App (extracted from legacy inline script)
(function(window){
  // Build/version stamp to help diagnose stale caching in the wild.
  // Update this string (or automate via build pipeline) whenever deploying meaningful changes.
  window.MenuPlanAppVersion = '2025-08-14a';
  try { console.log('[MenuPlanApp] version', window.MenuPlanAppVersion); } catch(_){ }
  if(window.Debug && Debug.isEnabled()) Debug.log('MENUPLAN','initializing');
  const sm = window.stateManager;
  const App = {};
  const STAFF_ACCESS_PATTERN = /^\S{1,20}$/;

  // Lightweight embedded Debug (fallback)
  if(!window.Debug){
    (function(w){
      const enabled = /[?&]debug=1/.test(w.location.search) || w.localStorage.getItem('debug')==='1';
      const api = {
        isEnabled: ()=>enabled,
        log: (...a)=>{ if(api.isEnabled()) console.log('[DEBUG]',...a); },
        warn: (...a)=>{ if(api.isEnabled()) console.warn('[DEBUG]',...a); },
        error: (...a)=>{ if(api.isEnabled()) console.error('[DEBUG]',...a); }
      };
      w.Debug = api;
    })(window);
  }

  // Lightweight embedded EventBus (fallback)
  if(!window.EventBus){
    class EB{ constructor(){this.h=new Map();} on(e,f){ if(!this.h.has(e)) this.h.set(e,new Set()); this.h.get(e).add(f); return ()=>this.off(e,f);} off(e,f){const s=this.h.get(e); if(s){s.delete(f); if(!s.size) this.h.delete(e);} } emit(e,p){const s=this.h.get(e); if(!s) return; [...s].forEach(fn=>{try{fn(p);}catch(err){console.error('[EventBus]',err);}});} }
    window.EventBus=new EB();
  }

  // Ensure a shared cache instance exists even if script load order changes
  (function ensureMenuPlanCache(){
    if(!window.MenuPlanCache || typeof window.MenuPlanCache.get !== 'function'){
  if(window.Debug && Debug.isEnabled()) Debug.log('MENUPLAN','installing inline cache fallback');
      const fallbackStore = new Map();
      window.MenuPlanCache = {
        get(uid){ const e = fallbackStore.get(uid); if(!e) return null; if(Date.now()>e.exp){ fallbackStore.delete(uid); return null;} return e.data; },
        set(uid,data,maxAge=120000){ fallbackStore.set(uid,{ data, exp: Date.now()+maxAge }); },
        invalidate(uid){ if(uid) fallbackStore.delete(uid); else fallbackStore.clear(); },
        invalidateAll(){ fallbackStore.clear(); }
      };
    }
  })();

  // Public bootstrap
  document.addEventListener('DOMContentLoaded', () => {
    attachGlobals();
    if (window.StaffAccessGate && StaffAccessGate.ready) {
      StaffAccessGate.ready.then((code) => {
        if (code) loadMenuPlan(code);
      });
    }
  });

  function attachGlobals(){
    window.loadMenuPlan = loadMenuPlan;
    window.handleKeyPress = handleKeyPress;
    window.handleEnterKey = UIUtils.handleEnterKey;
    // Expose selected helpers for legacy attribute handlers
    window.saveMealChanges = saveMealChanges;
    window.saveIngredientChanges = saveIngredientChanges;
    window.removeRecordFromMeal = removeRecordFromMeal;
    window.removeIngredientFromMeal = removeIngredientFromMeal;
    window.removeAllIngredientsFromMeal = removeAllIngredientsFromMeal;
    window.removeTimeslotFromMeal = (mealId,id)=>removeChipWrapper('Timeslot',mealId,id);
  // Expose soft-delete toggles for inline onclick handlers in rendered HTML
  window.toggleRemoveMeal = toggleRemoveMeal;
  window.toggleRemoveIngredient = toggleRemoveIngredient;
  }

  async function loadMenuPlan(accessCode){
    // Support both historical and current input IDs
    const input = document.getElementById('menuplan-access-code')
      || document.getElementById('menuplanAccessCode')
      || document.querySelector('#menuplan-login input[type="text"]');
    const gateCode = (window.StaffAccessGate && StaffAccessGate.getCode) ? StaffAccessGate.getCode() : '';
    const raw = accessCode != null ? String(accessCode) : (input?.value || gateCode || '');
    const uid = raw.trim();
    if (!uid) {
      UIUtils.showAlert('Please enter an access code.', 'error', 'menuplan-alert');
      return;
    }
    if (!STAFF_ACCESS_PATTERN.test(uid)) {
      UIUtils.showAlert('Access code must be 1-20 characters with no spaces.', 'error', 'menuplan-alert');
      return;
    }
    if(window.EventBus) EventBus.emit('menuplan:load:start', { uid });
    // Ensure alert hidden and loading shown even if CSS is not applied yet
    try {
      const alertEl = document.getElementById('menuplan-alert');
      if(alertEl){ alertEl.classList.remove('show'); alertEl.style.display = 'none'; }
      const loadEl = document.getElementById('menuplan-loading');
      if(loadEl){ loadEl.classList.add('show'); loadEl.style.display = 'flex'; }
      const btn = document.querySelector('.form-submit-button');
      if(btn){ btn.disabled = true; btn.classList.add('loading'); }
    } catch(_){}
    UIUtils.setLoadingState(true, { loadingElementId: 'menuplan-loading', buttonSelector: '.form-submit-button' });
    UIUtils.hideAlert('menuplan-alert');
    try {
      // Try cache first (stale-while-revalidate)
      const cached = window.MenuPlanCache && MenuPlanCache.get(uid);
      if(cached){
        if(window.Debug && Debug.isEnabled()) Debug.log('MENUPLAN','cache hit', uid);
        const loginEl = document.getElementById('menuplan-login');
        if(loginEl){ loginEl.style.display = 'none'; }
        renderMenuPlanInterface(cached);
        if(window.EventBus) EventBus.emit('menuplan:load:cache', { uid, data: cached });
        // background refresh
        fetchAndRender(uid, true);
      } else {
        await fetchAndRender(uid, false);
      }
    } catch(e){
      if(window.EventBus) EventBus.emit('menuplan:load:error', { uid, error: e });
      // Show alert visibly even without CSS
      try{
        const alertEl = document.getElementById('menuplan-alert');
        if(alertEl){ alertEl.textContent = 'Failed to load menu plan.'; alertEl.classList.add('show'); alertEl.style.display = 'block'; }
      }catch(_){}
      UIUtils.showApiError(e, 'Failed to load menu plan.', 'menuplan-alert');
    } finally {
      try{
        const loadEl = document.getElementById('menuplan-loading');
        if(loadEl){ loadEl.classList.remove('show'); loadEl.style.display = 'none'; }
        const btn = document.querySelector('.form-submit-button');
        if(btn){ btn.disabled = false; btn.classList.remove('loading'); }
      }catch(_){ }
      UIUtils.setLoadingState(false, { loadingElementId: 'menuplan-loading', buttonSelector: '.form-submit-button' });
    }
  }

  async function fetchAndRender(uid, background){
    const data = await MenuPlanAPI.getMenuPlan(uid);
  MenuPlanCache && MenuPlanCache.set(uid, data);
  const loginEl = document.getElementById('menuplan-login');
  if(loginEl){ loginEl.style.display = 'none'; }
    renderMenuPlanInterface(data);
    if(window.EventBus) EventBus.emit('menuplan:load:success', { uid, data, background });
  }

  function handleKeyPress(event){
    if (event.key === 'Enter') {
      event.preventDefault();
      loadMenuPlan();
    }
  }

  // Rendering
  function renderMenuPlanInterface(data){
  ensureDeletionStyles();
    window.menuData = data; // full dataset
    window.availableIngredients = data.ingredients || [];
    window.availableTimeslots = data.timeslots || [];
    window.availableCooks = data.cooks || [];

    const groceryList = (window.DataTransforms && DataTransforms.generateGroceryList(data)) || [];
    const mainElement = document.getElementById('menuplan-main');
    if (!mainElement) return;
    if(window.MenuPlanRendering){
      mainElement.innerHTML = MenuPlanRendering.buildMainHTML(data, groceryList);
    } else {
      mainElement.innerHTML = buildMainHTML(data, groceryList); // fallback
    }
    mainElement.classList.add('show');
    if(window.MenuPlanChips){
      MenuPlanChips.populateIngredientSelects();
      MenuPlanChips.populateTimeslotSelects();
      MenuPlanChips.populateCookSelects();
      MenuPlanChips.setupAddButtonListeners();
    }
  setupNewIngredientControls();
  setupNewMealControls();
  setupCalculatorValidation();
  }

  // buildMainHTML now lives in rendering.js (MenuPlanRendering)

  // (Chip & select logic moved to menuplanChips.js)

  // Dirty tracking (wrappers around stateManager)
  function setInitialFieldValue(name,value){ sm.registerField(name,value); }
  function setFormDirty(name,isDirty){ isDirty? sm.markDirty(name): sm.clearDirty(name); updateSaveButtonVisibility(); }
  function hasDirtyFields(){ return sm.anyDirty(); }

  function checkGenericDirty(fieldType, mealId, getOriginal, applyPending){
    const original = getOriginal(mealId);
    const current = new Set(original);
    applyPending(mealId,current);
    const dirty = !setsEqual(original,current);
    setFormDirty(`meal-${fieldType.toLowerCase()}s-${mealId}`, dirty);
    const container = document.querySelector(`[data-meal-id="${mealId}"][data-field="${fieldType}"]`);
    if(container){ container.classList.toggle('dirty', dirty); }
    updateSaveButtonVisibility();
    return dirty;
  }
  function setsEqual(a,b){ if(a.size!==b.size) return false; for(const v of a){ if(!b.has(v)) return false; } return true; }

  function checkIngredientDirtyState(mealId){
    return checkGenericDirty('Ingredient', mealId, (mealId)=>{
      const set = new Set();
      window.menuData?.mealIngredients?.filter(mi=>(mi.fields.Meals||[]).includes(mealId))
        .forEach(mi => (mi.fields.Ingredients||[]).forEach(id=>{
          const ing = window.availableIngredients?.find(i=>i.id===id);
          if(ing?.fields?.Name) set.add(ing.fields.Name);
        }));
      return set;
    }, (mealId,current)=>{
      sm.pending.additions.ingredients?.[mealId]?.forEach(add=>current.add(add.name));
      sm.pending.removals.ingredients?.[mealId]?.forEach(n=>current.delete(n));
      if (sm.pending.bulkRemovals.ingredients?.has?.(mealId)) current.clear();
    });
  }
  function checkTimeslotDirtyState(mealId){
    return checkGenericDirty('Timeslot', mealId, (mealId)=>{
      const set = new Set();
      const meal = window.menuData?.meals?.find(m=>m.id===mealId);
      (meal?.fields?.Timeslot ? (Array.isArray(meal.fields.Timeslot)?meal.fields.Timeslot:[meal.fields.Timeslot]) : []).forEach(id=>set.add(String(id)));
      return set;
    }, (mealId,current)=>{
      sm.pending.additions.timeslot?.[mealId]?.forEach(add=>current.add(String(add.id)));
      sm.pending.removals.timeslot?.[mealId]?.forEach(id=>current.delete(String(id)));
    });
  }
  function checkCookDirtyState(mealId){
    return checkGenericDirty('Cook', mealId, (mealId)=>{
      const set = new Set();
      const meal = window.menuData?.meals?.find(m=>m.id===mealId);
      (meal?.fields?.Cook ? (Array.isArray(meal.fields.Cook)?meal.fields.Cook:[meal.fields.Cook]) : []).forEach(id=>set.add(String(id)));
      return set;
    }, (mealId,current)=>{
      sm.pending.additions.cook?.[mealId]?.forEach(add=>current.add(String(add.id)));
      sm.pending.removals.cook?.[mealId]?.forEach(id=>current.delete(String(id)));
    });
  }

  // (Removal logic moved to menuplanChips.js)

  // Rendering of static sections
  // Rendering helpers moved to MenuPlanRendering (rendering.js)

  // Dirty UI / marking fields
  window.markFieldDirty = function(el){
    // Skip calculator context: calculator inputs are transient and should not participate in persistent dirty state
    if(el && el.closest && el.closest('.calculator-card[data-calculator="1"]')){
      return; // no-op
    }
    const name = el.name || el.id;
    const initial = sm.initialValues[name];
    // Normalize numeric comparison for PPA and other number inputs
    const isPPA = name && name.startsWith('meal-ppamount-');
    const asNumber = (v)=>{
      if(v === undefined || v === null || v === '') return 0;
      const n = parseFloat(String(v));
      return Number.isNaN(n) ? 0 : n;
    };
    let dirty;
    if(isPPA || el.type === 'number'){
      dirty = initial !== undefined && asNumber(initial) !== asNumber(el.value);
    } else {
      dirty = initial !== undefined && initial !== el.value;
    }
    el.classList.toggle('dirty', dirty);
    dirty ? sm.markDirty(name) : sm.clearDirty(name);
    updateSaveButtonVisibility();
  };

  function updateSaveButtonVisibility(){
    const dirtyKeys = Array.from(sm.dirtyKeys);
    const hasMeal = dirtyKeys.some(k=>k.startsWith('meal-') && !k.startsWith('ingredient-'));
    const hasIngredient = dirtyKeys.some(k=>k.startsWith('ingredient-'));
    const mealBtn = document.getElementById('save-meals-button');
    const ingBtn = document.getElementById('save-ingredients-button');
    if(mealBtn) mealBtn.style.display = hasMeal? 'block':'none';
    if(ingBtn) ingBtn.style.display = hasIngredient? 'block':'none';
  // Also update (or create) the global Save All bar visibility
  try { updateGlobalSaveBar && updateGlobalSaveBar(); } catch(_e){}
  }

  // --- Calculator validation & wiring ---
  function setupCalculatorValidation(){
    const card = document.querySelector('.calculator-card[data-calculator="1"]');
    if(!card) return;
    const nameEl = document.getElementById('calc-meal-name');
    const servesEl = document.getElementById('calc-serves');
    const btn = document.getElementById('calc-calc-btn');
    const mealId = card.getAttribute('data-meal-id') || 'calc-meal';

    function hasAtLeastOneIngredientWithAmount(){
      // Ingredient chips live inside [data-field="Ingredients"]
      const cont = card.querySelector(`[data-meal-id="${mealId}"][data-field="Ingredients"]`);
      if(!cont) return false;
      // Look for at least one qty input with a positive number
      const inputs = cont.querySelectorAll('input.form-chip-qty-input');
      for(const inp of inputs){
        const v = parseFloat(inp.value);
        if(!Number.isNaN(v) && v > 0) return true;
      }
      return false;
    }

    function validate(){
      const hasName = !!(nameEl && nameEl.value.trim());
      const serves = servesEl ? parseInt(servesEl.value, 10) : NaN;
      const servesValid = Number.isInteger(serves) && serves >= 1;
      const hasIngredient = hasAtLeastOneIngredientWithAmount();
      if(btn) btn.disabled = !(hasName && servesValid && hasIngredient);
      // Purge any accidental dirty keys originating from calculator chips (safety net)
      try {
        const toClear = [];
        sm.dirtyKeys.forEach(k=>{ if(k.includes('calc')) toClear.push(k); });
        toClear.forEach(k=> sm.clearDirty(k));
      } catch(_){ }
    }

    // Bind events
    if(nameEl){ nameEl.addEventListener('input', validate); }
    if(servesEl){ servesEl.addEventListener('input', validate); }

    // When chips are added/removed or amounts edited, re-validate
    // Delegate for qty inputs in the calculator section
    card.addEventListener('input', (e)=>{
      const t = e.target;
      if(t && t.classList && t.classList.contains('form-chip-qty-input')) validate();
    });
    card.addEventListener('click', (e)=>{
      const t = e.target;
      // Chip add buttons or remove buttons will change state
      if(t && (t.classList.contains('form-chip-add-button') || t.classList.contains('form-chip-remove'))){
        setTimeout(validate, 0);
      }
    });

    // Bind calculate action
    if(btn){
      btn.addEventListener('click', ()=>{
        // Guard in case validation is stale
        if(btn.disabled) return;
        const name = nameEl?.value?.trim() || '';
        const serves = parseInt(servesEl?.value || '0', 10);
        if(!name || !Number.isInteger(serves) || serves < 1) return;
        // Read calculator ingredients and per-recipe amounts
        const cont = card.querySelector(`[data-meal-id="${mealId}"][data-field="Ingredients"]`);
        const chips = cont ? Array.from(cont.querySelectorAll('.form-chip')) : [];
        const entries = chips.map(ch=>{
          const id = ch.getAttribute('data-ingredient-id');
          // If not present (calculator uses dataset on add), try input's data-ingredient-id
          let iid = id;
          if(!iid){
            const inp = ch.querySelector('input.form-chip-qty-input');
            iid = inp ? inp.getAttribute('data-ingredient-id') : null;
          }
          const inp = ch.querySelector('input.form-chip-qty-input');
          const val = inp ? parseFloat(inp.value) : NaN;
          return { id: iid, amount: (Number.isNaN(val)? 0 : val) };
        }).filter(e=>e.id);
        if(!entries.length) return;

        // Ensure new meal row exists
        ensureNewMealRow();
        const TEMP_MEAL_ID = 'new-meal-temp';
        const nameInput = document.getElementById('meal-name-new');
        if(nameInput){
          nameInput.value = name;
          // Trigger the new meal row dirty logic
          nameInput.dispatchEvent(new Event('input', { bubbles: true }));
        }

        // Clear any existing ingredients in the new meal row (idempotent behavior)
        try {
          const targetCont = document.querySelector(`[data-meal-id="${TEMP_MEAL_ID}"][data-field="Ingredients"]`);
          if(targetCont){ targetCont.innerHTML = '<div class="form-chips-empty">No ingredients</div>'; }
          if(sm?.pending){
            if(sm.pending.additions?.ingredients){ delete sm.pending.additions.ingredients[TEMP_MEAL_ID]; }
            if(sm.pending.removals?.ingredients){ delete sm.pending.removals.ingredients[TEMP_MEAL_ID]; }
          }
          // Clear any ppa dirty keys for temp meal
          if(sm?.dirtyKeys){
            const keys = Array.from(sm.dirtyKeys).filter(k=>k.startsWith(`meal-ppamount-${TEMP_MEAL_ID}-`));
            keys.forEach(k=> sm.clearDirty(k));
          }
        } catch(_){ }

        // Add chips and set per-person amounts
          // Add chips and set per-person amounts, tracking pending additions and dirty state
          entries.forEach(({id, amount})=>{
            const perPerson = serves > 0 ? (amount / serves) : 0;
            const avail = (window.availableIngredients||[]).find(i=>i.id===id);
            const name = avail?.fields?.Name || 'Ingredient';
            const unit = avail?.fields?.Unit || '';
            const cont = document.querySelector(`[data-meal-id="${TEMP_MEAL_ID}"][data-field="Ingredients"]`);
            if(!cont) return;
            cont.querySelector('.form-chips-empty')?.remove();
            const chip = document.createElement('div');
            const inputId = `meal-ppamount-${TEMP_MEAL_ID}-${id}`;
            chip.className='form-chip';
            chip.dataset.ingredientId = id;
            chip.dataset.ingredientName = name;
            chip.innerHTML = `<span class="form-chip-text">${name}</span><input class="form-chip-qty-input" id="${inputId}" name="${inputId}" data-meal-id="${TEMP_MEAL_ID}" data-ingredient-id="${id}" type="number" inputmode="decimal" step="1" min="0" placeholder="0" aria-label="Quantity for ${name}" onchange="markFieldDirty(this)" oninput="markFieldDirty(this)" /><span class="form-chip-unit">${unit}</span><button class="form-chip-remove" onclick="removeIngredientFromMeal('${TEMP_MEAL_ID}','${name}')" type="button" title="Remove ingredient">×</button>`;
            cont.appendChild(chip);
            // Track pending addition so ingredient list is recognized as dirty for the new meal
            try { if(window.stateManager && typeof window.stateManager.trackAddition==='function'){ window.stateManager.trackAddition('ingredients', TEMP_MEAL_ID, { id, name }); } } catch(_){ }
            // Register initial value 0 for dirty comparison, then set per-person and mark dirty
            try { if(window.stateManager && typeof window.stateManager.registerField==='function'){ window.stateManager.registerField(inputId, '0'); } } catch(_){ }
            const input = document.getElementById(inputId);
            if(input){
              const val = Number.isFinite(perPerson) ? perPerson : 0;
              const rounded = parseFloat((val).toFixed(4));
              input.value = String(rounded);
              if(typeof window.markFieldDirty === 'function') window.markFieldDirty(input);
            }
          });
          // Recompute ingredient dirty state for the new meal and refresh selects
          try { if(typeof window.checkIngredientDirtyState==='function') window.checkIngredientDirtyState(TEMP_MEAL_ID); } catch(_){ }
          if(window.MenuPlanChips){
            MenuPlanChips.populateIngredientSelects();
            MenuPlanChips.setupAddButtonListeners();
          }

        // Make sure add/select handlers are live for the new meal row
        if(window.MenuPlanChips){
          MenuPlanChips.populateIngredientSelects();
          MenuPlanChips.setupAddButtonListeners();
        }

        // Scroll into view for convenience
        try {
          document.getElementById('new-meal-row')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } catch(_){ }

        // Clear calculator UI & state (calculator is a transient tool, not persisted)
        try {
          nameEl.value='';
          servesEl.value='';
          if(cont){ cont.innerHTML = '<div class="form-chips-empty">No ingredients</div>'; }
          // Remove any dirty keys that originated from calculator provisional inputs (meal-ppamount-calc or calc-meal)
          const calcDirty = Array.from(sm.dirtyKeys).filter(k=>k.startsWith('meal-ppamount-calc'));
          calcDirty.forEach(k=> sm.clearDirty(k));
          validate();
        } catch(_){ }
      });
    }

    // Initial state
    validate();
  }

  // --- New Ingredient Creation ---
  function setupNewIngredientControls(){
    const ingSaveBtn = document.getElementById('save-ingredients-button');
    if(!ingSaveBtn) return;
    if(!document.getElementById('add-ingredient-trigger')){
      const trigger = document.createElement('button');
      trigger.type='button';
      trigger.id='add-ingredient-trigger';
      trigger.className='form-chip-add-button';
      trigger.textContent='+';
      trigger.title='Add new ingredient row';
      ingSaveBtn.parentElement.insertBefore(trigger, ingSaveBtn);
      trigger.addEventListener('click', ()=>ensureNewIngredientRow());
    }
  }

  // --- New Meal Creation ---
  function setupNewMealControls(){
    const mealSaveBtn = document.getElementById('save-meals-button');
    if(!mealSaveBtn) return;
    if(!document.getElementById('add-meal-trigger')){
      const trigger = document.createElement('button');
      trigger.type='button';
      trigger.id='add-meal-trigger';
      trigger.className='form-chip-add-button';
      trigger.textContent='+';
      trigger.title='Add new meal row';
      mealSaveBtn.parentElement.insertBefore(trigger, mealSaveBtn);
      trigger.addEventListener('click', ()=>ensureNewMealRow());
    }
  }

  function ensureNewMealRow(){
    if(document.getElementById('new-meal-row')) return;
    const mealSaveBtn = document.getElementById('save-meals-button');
    const trigger = document.getElementById('add-meal-trigger');
    if(!mealSaveBtn || !trigger) return;
    const wrapper = document.createElement('div');
    wrapper.id = 'new-meal-row';
    wrapper.className = 'form-record-item new-meal-row';
    const TEMP_MEAL_ID = 'new-meal-temp';
    const timeslotSection = window.MenuPlanRendering ? MenuPlanRendering.sectionChips('Timeslot', '<div class="form-chips-empty">No time assigned</div>', TEMP_MEAL_ID) : '';
    const cookSection = window.MenuPlanRendering ? MenuPlanRendering.sectionChips('Cook', '<div class="form-chips-empty">No cook assigned</div>', TEMP_MEAL_ID) : '';
    const ingredientSection = window.MenuPlanRendering ? MenuPlanRendering.sectionChips('Ingredients', '<div class="form-chips-empty">No ingredients</div>', TEMP_MEAL_ID) : '';
    wrapper.setAttribute('data-meal-id', TEMP_MEAL_ID);
    wrapper.innerHTML = `
      <div class="form-record-title" style="display:grid;grid-template-columns:1fr 40px;column-gap:.75rem;align-items:center;">
        <input class="form-input meal-name-input form-record-title-input" id="meal-name-new" name="meal-name-new" value="" placeholder="Meal Name" />
        <button type="button" id="cancelNewMealBtn" class="form-chip-remove" title="Cancel new meal" style="width:32px;height:32px;line-height:1;">×</button>
      </div>
      <div class="form-record-details">
        ${timeslotSection}
        ${cookSection}
        ${ingredientSection}
      </div>
      <div class="form-field-container status" style="margin-top:4px;"><span id="newMealStatus" class="new-meal-status" style="font-size:0.70em;color:var(--color-text-secondary);"></span></div>
    `;
    // Insert above the + trigger so the trigger stays at the bottom
    trigger.parentElement.insertBefore(wrapper, trigger);

    const nameEl = document.getElementById('meal-name-new');
    const cancelBtn = document.getElementById('cancelNewMealBtn');
    const statusEl = document.getElementById('newMealStatus');
    const onChange = ()=>{
      const hasName = !!nameEl.value.trim();
      wrapper.classList.toggle('dirty', hasName);
      if(hasName){ sm.markDirty('meal-new'); } else { sm.clearDirty('meal-new'); }
      updateSaveButtonVisibility();
    };
    nameEl.addEventListener('input', onChange);
    cancelBtn.addEventListener('click', ()=>{ wrapper.remove(); sm.clearDirty('meal-new'); updateSaveButtonVisibility(); });
    onChange();
    // Initialize chip selects for temporary meal row
    if(window.MenuPlanChips){
      MenuPlanChips.populateTimeslotSelects();
      MenuPlanChips.populateCookSelects();
      MenuPlanChips.populateIngredientSelects();
      MenuPlanChips.setupAddButtonListeners();
    }
  }

  function ensureNewIngredientRow(){
    if(document.getElementById('new-ingredient-row')) return;
  const ingSaveBtn = document.getElementById('save-ingredients-button');
  const trigger = document.getElementById('add-ingredient-trigger');
  if(!ingSaveBtn || !trigger) return;
    const wrapper = document.createElement('div');
    wrapper.id = 'new-ingredient-row';
    wrapper.className = 'form-record-item new-ingredient-row';
    const unitSelect = (window.MenuPlanRendering ? MenuPlanRendering.unitSelect('ingredient-unit-new','', 'new') : '<select></select>');
    const categorySelect = (window.MenuPlanRendering ? MenuPlanRendering.categorySelect('ingredient-category-new','', 'new') : '<select></select>');
    wrapper.innerHTML = `
      <div class=\"ingredient-grid\" style=\"display:grid;grid-template-columns:repeat(5,minmax(0,1fr)) 40px;column-gap:.75rem;row-gap:.5rem;align-items:start;\">\n        <div class=\"form-field-container name-cell\" style=\"grid-column:1 / span 4;min-width:0;\"><input class=\"form-input\" id=\"ingredient-name-new\" placeholder=\"Ingredient Name\" style=\"width:100%;\" /></div>\n        <div class=\"form-field-container unit-cell\" style=\"grid-column:5 / span 2;grid-row:1;white-space:nowrap;min-width:0;\">${unitSelect}</div>\n        <div class=\"form-field-container category-cell\" style=\"grid-column:1 / span 5;grid-row:2;min-width:0;\">${categorySelect}</div>\n        <div class=\"form-field-container btn-cell\" style=\"grid-column:6;grid-row:2;display:flex;align-items:center;justify-content:flex-end;\"><button type=\"button\" id=\"cancelNewIngredientBtn\" class=\"form-chip-remove\" title=\"Cancel new ingredient\" style=\"width:32px;height:32px;line-height:1;\">×</button></div>\n        <div class=\"form-field-container status-cell\" style=\"grid-column:1 / -1;grid-row:3;\"><span id=\"newIngredientStatus\" class=\"new-ing-status\" style=\"font-size:0.70em;color:var(--color-text-secondary);\"></span></div>\n      </div>`;
  // Insert above the + trigger so the trigger stays at the bottom
  trigger.parentElement.insertBefore(wrapper, trigger);

    const nameEl = document.getElementById('ingredient-name-new');
    const unitEl = document.getElementById('ingredient-unit-new');
    const catEl = document.getElementById('ingredient-category-new');
    const cancelBtn = document.getElementById('cancelNewIngredientBtn');
    const statusEl = document.getElementById('newIngredientStatus');

    function setInvalid(el, isInvalid, msg){
      if(!el) return;
      el.classList.toggle('is-invalid', !!isInvalid);
      el.classList.toggle('dirty', !isInvalid && (el.value || '').trim().length>0); // keep dirty accent only if not invalid
      if(isInvalid){
        el.setAttribute('aria-invalid','true');
      } else {
        el.removeAttribute('aria-invalid');
      }
      if(isInvalid && statusEl && msg){ statusEl.textContent = msg; }
    }

    function validateNewIngredient(){
      const name = nameEl.value.trim();
      const unit = unitEl.value;
      const category = catEl.value;
      const any = name || unit || category;
      const nameValid = !!name;
      const unitValid = !!unit;
      const categoryValid = !!category;
      // Manage dirty tracking
      if(any){
        wrapper.classList.add('dirty','is-dirty');
        if(window.stateManager) window.stateManager.markDirty('ingredient-new');
      } else {
        wrapper.classList.remove('dirty','is-dirty');
        if(window.stateManager) window.stateManager.clearDirty('ingredient-new');
      }
      // Field invalid visuals
      setInvalid(nameEl, any && !nameValid, 'Enter a name');
      setInvalid(unitEl, any && !unitValid, 'Select a unit');
      setInvalid(catEl, any && !categoryValid, 'Select a category');
      // Aggregate message
      if(statusEl){
        if(!any){
          statusEl.textContent = '';
        } else if(nameValid && unitValid && categoryValid){
          statusEl.textContent = 'Ready to save';
        } else {
          // message already set by first failing field; keep it
        }
      }
      // Disable ingredient save button when incomplete
      const ingSaveBtn = document.getElementById('save-ingredients-button');
      if(ingSaveBtn){
        const canSave = !any || (nameValid && unitValid && categoryValid); // allow save if row empty (no creation) or fully valid
        ingSaveBtn.disabled = !canSave;
      }
      if(window.updateSaveButtonVisibility) window.updateSaveButtonVisibility();
    }

    nameEl.addEventListener('input', validateNewIngredient);
    unitEl.addEventListener('change', validateNewIngredient);
    catEl.addEventListener('change', validateNewIngredient);
    cancelBtn.addEventListener('click', ()=>{ wrapper.remove(); if(window.stateManager) window.stateManager.clearDirty('ingredient-new'); if(window.updateSaveButtonVisibility) window.updateSaveButtonVisibility(); validateNewIngredient(); });
    validateNewIngredient();
  }

  function clearAllDirtyIndicators(selector='.meal-name-input, .form-input, .form-select, .form-textarea, .form-chip-qty-input'){
    document.querySelectorAll(selector).forEach(el=>el.classList.remove('dirty'));
    sm.dirtyKeys.clear();
    updateSaveButtonVisibility();
  }

  // Saving
  async function saveMealChanges(){
  const outcome = { success:false, skipped:false, createdMeal:false, deletedMeals:[], errors:[] };
  if(!hasDirtyFields()) { outcome.skipped = true; return outcome; }
    const btn = document.getElementById('save-meals-button');
    btn.disabled = true; btn.textContent='Saving...';
    if(window.EventBus) EventBus.emit('menuplan:meals:save:start', {});
    try {
      // Handle potential new meal row first
      let createdMeal = null;
      const TEMP_MEAL_ID = 'new-meal-temp';
      const newRow = document.getElementById('new-meal-row');
      if(newRow){
        const nameEl = document.getElementById('meal-name-new');
        const name = nameEl?.value.trim();
        const hasTempAdds = (
          (sm.pending.additions.ingredients && sm.pending.additions.ingredients[TEMP_MEAL_ID] && sm.pending.additions.ingredients[TEMP_MEAL_ID].length>0) ||
          (sm.pending.additions.timeslot && sm.pending.additions.timeslot[TEMP_MEAL_ID] && sm.pending.additions.timeslot[TEMP_MEAL_ID].length>0) ||
          (sm.pending.additions.cook && sm.pending.additions.cook[TEMP_MEAL_ID] && sm.pending.additions.cook[TEMP_MEAL_ID].length>0)
        );
        if(!name && hasTempAdds){
          UIUtils.showAlert('Enter a Meal Name to create this meal. You may leave Cook and Ingredients empty.', 'warning', 'menuplan-alert');
          throw new Error('Missing meal name for new meal with pending chips');
        }
        if(name){
          if(MenuPlanAPI?.createMeal){
            const result = await MenuPlanAPI.createMeal({ name });
            createdMeal = result.meal || result;
            if(!window.menuData) window.menuData = {};
            if(!window.menuData.meals) window.menuData.meals = [];
            window.menuData.meals.push(createdMeal);
            // Remap pending changes from TEMP_MEAL_ID to real id
            if(createdMeal?.id){
              ['ingredients','timeslot','cook'].forEach(cat=>{
                if(sm.pending.additions[cat] && sm.pending.additions[cat][TEMP_MEAL_ID]){
                  sm.pending.additions[cat][createdMeal.id] = sm.pending.additions[cat][TEMP_MEAL_ID];
                  delete sm.pending.additions[cat][TEMP_MEAL_ID];
                }
                if(sm.pending.removals[cat] && sm.pending.removals[cat][TEMP_MEAL_ID]){
                  sm.pending.removals[cat][createdMeal.id] = sm.pending.removals[cat][TEMP_MEAL_ID];
                  delete sm.pending.removals[cat][TEMP_MEAL_ID];
                }
              });
              if(sm.pending.bulkRemovals?.ingredients?.has?.(TEMP_MEAL_ID)){
                sm.pending.bulkRemovals.ingredients.delete(TEMP_MEAL_ID);
                sm.pending.bulkRemovals.ingredients.add(createdMeal.id);
              }
              // Remap PPA input IDs for temp meal to new meal id
              try {
                const oldPrefix = 'meal-ppamount-'+TEMP_MEAL_ID+'-';
                const newPrefix = 'meal-ppamount-'+createdMeal.id+'-';
                document.querySelectorAll(`input[id^="${oldPrefix}"]`).forEach(inp=>{
                  const suffix = inp.id.substring(oldPrefix.length);
                  const newId = newPrefix + suffix;
                  if(sm.initialValues[inp.id] !== undefined){
                    sm.initialValues[newId] = sm.initialValues[inp.id];
                    delete sm.initialValues[inp.id];
                  }
                  if(sm.currentValues[inp.id] !== undefined){
                    sm.currentValues[newId] = sm.currentValues[inp.id];
                    delete sm.currentValues[inp.id];
                  }
                  if(sm.dirtyKeys.has(inp.id)){
                    sm.dirtyKeys.delete(inp.id);
                    sm.dirtyKeys.add(newId);
                  }
                  inp.id = newId;
                  inp.name = newId;
                  inp.setAttribute('data-meal-id', createdMeal.id);
                });
              } catch(_e) { /* ignore */ }
            }
          }
        }
        // Defer removal of new meal row until after full save success so user doesn't lose unsaved context on failure
        if(!name && !hasTempAdds){
          // Empty placeholder row can be removed immediately (nothing to preserve)
          newRow.remove();
          sm.clearDirty && sm.clearDirty('meal-new');
        }
      }
      // Compute pending deletions up-front so we can handle delete-only saves
      const mealDeleteIds = Array.from(sm.dirtyKeys).filter(k=>k.startsWith('meal-delete-')).map(k=>k.replace('meal-delete-',''));
      const requestBody = buildMealPayload();
      let data = null;
      if(requestBody && Object.keys(requestBody).length>0){
        try { console.log('[menuplan] updateMeal payload', JSON.parse(JSON.stringify(requestBody))); } catch(_){ }
        // Detect empty operations (defensive) to avoid unnecessary 500 from function expecting at least one meaningful array
        const meaningful = ['updates','recordRemovals','ingredientRemovals','ingredientAdditions','ingredientAmounts','timeslotAdditions','timeslotRemovals','cookAdditions','cookRemovals']
          .some(k=>Array.isArray(requestBody[k]) && requestBody[k].length>0);
        if(!meaningful){
          console.log('[menuplan] updateMeal skipped (no meaningful operations)');
        } else {
          data = await MenuPlanAPI.updateMeal(requestBody);
        }
      } else if(!mealDeleteIds.length && !createdMeal){
        UIUtils.showAlert('No changes to save.','info','menuplan-alert');
        outcome.skipped = true;
        return outcome;
      }
      // Execute deletions if queued (after updates or as delete-only)
      if(mealDeleteIds.length){
        if(window.EventBus) EventBus.emit('menuplan:meals:delete:batch:start', { ids: mealDeleteIds });
        for(const id of mealDeleteIds){
          try {
            await MenuPlanAPI.deleteMeal(id);
            if(window.menuData?.meals){ window.menuData.meals = window.menuData.meals.filter(m=>m.id!==id); }
            const card = document.querySelector(`.form-record-item[data-meal-id="${id}"]`);
            card && card.remove();
            sm.clearDirty('meal-delete-'+id);
            if(window.EventBus) EventBus.emit('menuplan:meal:delete:success', { id });
            outcome.deletedMeals.push(id);
          } catch(e){
            console.error('Delete failed for meal', id, e);
            if(window.EventBus) EventBus.emit('menuplan:meal:delete:error', { id, error: e });
            UIUtils.showApiError(e, 'Failed to delete one or more meals.','menuplan-alert');
            outcome.errors.push(e);
          }
        }
      }
      clearAllDirtyIndicators();
      sm.snapshotNewInitials(Object.keys(sm.currentValues));
      sm.extractAndClearPending();
      // Post-create DOM insert (if created)
      if(createdMeal && window.MenuPlanRendering){
        const trigger = document.getElementById('add-meal-trigger');
        if(trigger){
          const html = MenuPlanRendering.buildMealCard(createdMeal, window.menuData.mealIngredients||[], window.availableIngredients||[]);
          const holder = document.createElement('div'); holder.innerHTML = html.trim();
          trigger.parentElement.insertBefore(holder.firstElementChild, trigger);
          if(window.MenuPlanChips){
            MenuPlanChips.populateTimeslotSelects();
            MenuPlanChips.populateCookSelects();
            MenuPlanChips.populateIngredientSelects();
            MenuPlanChips.setupAddButtonListeners();
          }
          if(window.EventBus) EventBus.emit('menuplan:meal:new', { meal: createdMeal, via:'save' });
        }
  // Now safely remove temp row & clear flag
  const leftoverRow = document.getElementById('new-meal-row');
  if(leftoverRow){ leftoverRow.remove(); }
  sm.clearDirty && sm.clearDirty('meal-new');
      }
  if(window.MenuPlanCache){ MenuPlanCache.invalidateAll(); }
  await loadMenuPlan();
  // Clean up any stale deletion placeholders after fresh load
  document.querySelectorAll('.form-chip-deleted').forEach(el=>el.remove());
      UIUtils.showAlert(createdMeal ? 'Meal created and changes saved!' : 'Meal changes saved successfully!','success','menuplan-alert');
      if(window.EventBus) EventBus.emit('menuplan:meals:save:success', { requestBody, data, created: createdMeal });
  if(window.MenuPlanCache){ MenuPlanCache.invalidateAll(); }
      outcome.success = true;
      outcome.createdMeal = !!createdMeal;
    } catch(e){
  try { console.error('[menuplan] saveMealChanges error', e, e?.status, e?.payload); } catch(_){ console.error(e); }
      UIUtils.showApiError(e, 'Failed to save changes.','menuplan-alert');
      if(window.EventBus) EventBus.emit('menuplan:meals:save:error', { error: e });
      outcome.errors.push(e);
    } finally {
      btn.disabled=false; btn.textContent='Save Changes';
      updateGlobalSaveBar();
    }
    return outcome;
  }
  function buildMealPayload(){
    const updates = [];
  // NOTE: Future: leverage MenuPlanRecordAdapter.buildMealPatch to send minimal patches per meal
    sm.dirtyKeys.forEach(key=>{
      if(key.startsWith('meal-name-')){
        const el = document.getElementById(key);
        if(el){ updates.push({ id: el.dataset.mealId, fields: { Name: el.value.trim() }}); }
      }
    });
    const { additions, removals, bulkRemovals } = sm.pending;
    const payload = {};
    if(updates.length) payload.updates = updates;
    if(additions.ingredients){
      const arr = Object.entries(additions.ingredients).map(([mealId,list])=>({ mealId, ingredients:list })); if(arr.length) payload.ingredientAdditions=arr;
    }
    if(additions.timeslot){
      const arr = Object.entries(additions.timeslot).map(([mealId,list])=>({ mealId, timeslots:list })); if(arr.length) payload.timeslotAdditions=arr;
    }
    if(additions.cook){
      const arr = Object.entries(additions.cook).map(([mealId,list])=>({ mealId, cooks:list })); if(arr.length) payload.cookAdditions=arr;
    }
    // Collect Per Person Amount updates from dirty PPA inputs
    const ppaUpdates = [];
    Array.from(sm.dirtyKeys).forEach(key=>{
      if(key.startsWith('meal-ppamount-')){
        const el = document.getElementById(key);
        if(!el) return;
  const remainder = key.substring('meal-ppamount-'.length); // <mealId>-<ingredientId>
  if(remainder.startsWith('new-meal-temp')) return; // stale temp key, skip
  // Some calculator provisional ids looked like calc-meal-<id>; we only want real Airtable rec IDs
  const parts = remainder.split('-');
  if(parts.length < 2) return;
  const ingredientId = parts.pop();
  const mealId = parts.shift();
  // Skip provisional calculator keys (mealId like 'calc' or starting with 'calc')
  if(mealId === 'calc' || mealId.startsWith('calc')) return;
  // Skip malformed ingredient IDs (must look like Airtable rec id)
  if(!/^rec[A-Za-z0-9]{10,}$/.test(ingredientId)) return;
        // Skip if a bulk removal of ingredients is queued for this meal
        const bulkRemoveThisMeal = !!bulkRemovals?.ingredients?.has?.(mealId);
        if(bulkRemoveThisMeal) return;
        // Parse numeric amount, treat blank as 0
        const v = parseFloat(el.value);
        const amount = Number.isNaN(v) ? 0 : v;
        ppaUpdates.push({ mealId, ingredientId, amount });
      }
    });
    if(ppaUpdates.length) payload.ingredientAmounts = ppaUpdates;
    const ingredientRemovals=[];
    if(bulkRemovals.ingredients){ bulkRemovals.ingredients.forEach(mealId=>ingredientRemovals.push({ mealId, removeAll:true })); }
    if(removals.ingredients){ Object.entries(removals.ingredients).forEach(([mealId,names])=>{ if(names.length && !ingredientRemovals.some(r=>r.mealId===mealId && r.removeAll)) ingredientRemovals.push({ mealId, removeSpecific:names }); }); }
    // Fallback inference: if user removed chips (placeholders present) but tracking failed (e.g., undo/redo edge), derive names from placeholder chips
    if(!removals.ingredients || Object.keys(removals.ingredients).length===0){
      document.querySelectorAll('.form-chip-deleted').forEach(ph=>{
        const ingrName = ph.dataset.placeholderFor;
        const mealContainer = ph.closest('.form-chips-container');
        if(!mealContainer) return;
        const mealId = mealContainer.getAttribute('data-meal-id');
        if(!mealId || !ingrName) return;
        let entry = ingredientRemovals.find(r=>r.mealId===mealId && !r.removeAll);
        if(!entry){ entry = { mealId, removeSpecific: [] }; ingredientRemovals.push(entry); }
        if(!entry.removeSpecific.includes(ingrName)) entry.removeSpecific.push(ingrName);
      });
    }
    // Augment each removal with concrete ingredient record IDs for backend robustness
    if(ingredientRemovals.length){
      const nameToIdMap = new Map();
      (window.availableIngredients||[]).forEach(ing=>{ const n=(ing.fields?.Name||'').trim().toLowerCase(); if(n) nameToIdMap.set(n, ing.id); });
      ingredientRemovals.forEach(r=>{
        if(r.removeAll) return; // not needed
        const ids=[]; const namesClean=[];
        // Prefer directly tracked id/name pairs from removal time (more precise if duplicates exist)
        const metaPairs = (window._ingredientRemovalMeta?.ingredients?.[r.mealId]) || [];
        const directMatches = metaPairs.filter(p=> (r.removeSpecific||[]).includes(p.name));
        if(directMatches.length){
          directMatches.forEach(p=>{ if(p.id && !ids.includes(p.id)) ids.push(p.id); namesClean.push(p.name); });
        } else {
          (r.removeSpecific||[]).forEach(n=>{
            const key=(n||'').trim().toLowerCase();
            if(!key) return;
            const id = nameToIdMap.get(key);
            if(id && !ids.includes(id)) ids.push(id);
            namesClean.push(n);
          });
        }
        if(ids.length) r.removeSpecificIds = ids;
        if(namesClean.length) r.removeSpecific = namesClean; // normalized spacing
      });
    }
    if(ingredientRemovals.length) payload.ingredientRemovals=ingredientRemovals;
    const recordRemovals=[];
    ['timeslot','cook'].forEach(cat=>{ if(removals[cat]) Object.entries(removals[cat]).forEach(([mealId,ids])=>{ if(ids.length) recordRemovals.push({ mealId, fieldType: cat.charAt(0).toUpperCase()+cat.slice(1), removedIds: ids }); }); });
    if(recordRemovals.length) payload.recordRemovals=recordRemovals;
    return payload;
  }

  async function saveIngredientChanges(){
  const outcome = { success:false, skipped:false, createdIngredient:false, deleted:[], errors:[] };
    // Handle potential new ingredient row first (do not rely on precomputed dirty list yet)
    let createdIngredient = null;
    const newRow = document.getElementById('new-ingredient-row');
    if(newRow){
      const nameEl = document.getElementById('ingredient-name-new');
      const unitEl = document.getElementById('ingredient-unit-new');
      const catEl = document.getElementById('ingredient-category-new');
      const name = nameEl?.value.trim();
      const unit = unitEl?.value;
      const category = catEl?.value;
      const anyFilled = name || unit || category;
      const allFilled = name && unit && category;
      if(anyFilled && !allFilled){
        UIUtils.showAlert('Complete Name, Unit, and Category or cancel the new ingredient.', 'warning', 'menuplan-alert');
  outcome.skipped = true;
  return outcome; // Abort save; let user finish or cancel
      }
      if(allFilled){
        try {
          if(MenuPlanAPI?.createIngredient){
            const payload = { name, unit, category };
            const result = await MenuPlanAPI.createIngredient(payload);
            createdIngredient = result.ingredient || result;
            if(window.Debug?.isEnabled()) console.log('[menuplanApp] created ingredient', createdIngredient);
            if(!window.availableIngredients) window.availableIngredients = [];
            window.availableIngredients.push(createdIngredient);
            window.availableIngredients.sort((a,b)=> (a.fields?.Name||'').localeCompare(b.fields?.Name||''));
          }
        } catch(e){
          console.error('Failed to create new ingredient during save', e);
          UIUtils.showApiError(e, 'Failed to create new ingredient. Fix and retry.', 'menuplan-alert');
    outcome.errors.push(e);
    return outcome;
        }
      }
      // Remove row & dirty flag regardless (empty or created successfully)
      newRow.remove();
      sm.clearDirty && sm.clearDirty('ingredient-new');
    }

    // Now gather dirty existing ingredient field keys AFTER new row handling
  const dirty = Array.from(sm.dirtyKeys).filter(k=>k.startsWith('ingredient-'));
  const deleteIds = dirty.filter(k=>k.startsWith('ingredient-delete-')).map(k=>k.replace('ingredient-delete-',''));
  if(!dirty.length && !createdIngredient && !deleteIds.length) { outcome.skipped = true; return outcome; }
    const btn = document.getElementById('save-ingredients-button');
    btn.disabled=true; btn.textContent='Saving...';
    if(window.EventBus) EventBus.emit('menuplan:ingredients:save:start', {});
    try {
      const updates = collectIngredientUpdates(dirty.filter(k=>!k.startsWith('ingredient-delete-')));
      let data = null;
      if(updates.length){
        data = await MenuPlanAPI.updateIngredient({ ingredientUpdates: updates });
      }
      // Perform deletions after updates
      if(deleteIds.length){
        if(window.EventBus) EventBus.emit('menuplan:ingredients:delete:batch:start', { ids: deleteIds });
        for(const id of deleteIds){
          try {
            await MenuPlanAPI.deleteIngredient(id);
            // Remove from local datasets
            if(window.availableIngredients){ window.availableIngredients = window.availableIngredients.filter(i=>i.id!==id); }
            if(window.menuData){ window.menuData.ingredients = window.menuData.ingredients.filter(i=>i.id!==id); }
            const card = document.querySelector(`.form-record-item[data-ingredient-id="${id}"]`);
            card && card.remove();
            sm.clearDirty('ingredient-delete-'+id);
            if(window.EventBus) EventBus.emit('menuplan:ingredient:delete:success', { id });
            outcome.deleted.push(id);
          } catch(e){
            console.error('Delete failed for ingredient', id, e);
            if(window.EventBus) EventBus.emit('menuplan:ingredient:delete:error', { id, error: e });
            UIUtils.showApiError(e, 'Failed to delete one or more ingredients.','menuplan-alert');
            // Continue attempting remaining deletions
            outcome.errors.push(e);
          }
        }
      }
      // If we only created a new ingredient and no updates, treat success
      if(createdIngredient && window.MenuPlanRendering){
        // Insert new ingredient editing row
        const trigger = document.getElementById('add-ingredient-trigger');
        if(trigger){
          const html = MenuPlanRendering.buildIngredientCard(createdIngredient);
          const holder = document.createElement('div'); holder.innerHTML = html.trim();
          trigger.parentElement.insertBefore(holder.firstElementChild, trigger);
        }
        if(window.MenuPlanChips) MenuPlanChips.populateIngredientSelects();
        if(window.EventBus) EventBus.emit('menuplan:ingredient:new', { ingredient: createdIngredient, via:'save' });
      }
      if(createdIngredient && !updates.length && !deleteIds.length){
        UIUtils.showAlert('Ingredient added successfully!','success','menuplan-alert');
      } else if(updates.length && !deleteIds.length){
        UIUtils.showAlert('Ingredient changes saved successfully!','success','menuplan-alert');
      } else if(deleteIds.length && !updates.length && !createdIngredient){
        UIUtils.showAlert('Ingredient(s) removed.','success','menuplan-alert');
      } else if(deleteIds.length || updates.length || createdIngredient){
        UIUtils.showAlert('Ingredient updates applied.','success','menuplan-alert');
      } else {
        UIUtils.showAlert('No ingredient changes to save.','info','menuplan-alert');
      }
      // snapshot & clear
      dirty.forEach(k=>{ const el=document.getElementById(k); if(el) sm.registerField(k, el.value); sm.clearDirty(k); });
      updateSaveButtonVisibility();
      sm.snapshotNewInitials(dirty);
      btn.style.display='none';
  if(window.EventBus) EventBus.emit('menuplan:ingredients:save:success', { updates, data, created: createdIngredient, deleted: deleteIds });
  if(window.MenuPlanCache){ MenuPlanCache.invalidateAll(); }
      outcome.success = true;
      outcome.createdIngredient = !!createdIngredient;
    } catch(e){
      console.error(e);
      UIUtils.showApiError(e, 'Failed to save ingredient changes.','menuplan-alert');
      if(window.EventBus) EventBus.emit('menuplan:ingredients:save:error', { error: e });
      outcome.errors.push(e);
    } finally {
      btn.disabled=false; btn.textContent='Save Ingredient Changes';
      updateGlobalSaveBar();
    }
    return outcome;
  }
  function collectIngredientUpdates(dirty){
    const updates=[];
    dirty.forEach(key=>{
      const el = document.getElementById(key);
      if(!el) return;
      const [_, type, field, id] = key.split('-'); // ingredient-name-<id> etc.
      if(type !== 'ingredient') return;
      const ingId = id;
      if(ingId && field){
        let update=updates.find(u=>u.id===ingId);
        if(!update){ update={ id:ingId, fields:{} }; updates.push(update);} 
        const v = (el.value || '').trim();
        const fieldName = field === 'name' ? 'Name' : (field === 'unit' ? 'Unit' : (field === 'category' ? 'Category' : null));
        if(fieldName){ update.fields[fieldName]=v; }
      }
    });
    return updates;
  }

  function toggleRemoveIngredient(ingredientId){
    const card = document.querySelector(`.form-record-item[data-ingredient-id="${ingredientId}"]`);
    if(!card) return;
    const deleteKey = 'ingredient-delete-' + ingredientId;
    const removing = !card.classList.contains('pending-soft-delete');
    const nameInput = card.querySelector('input.ingredient-name-input');
    const selects = card.querySelectorAll('select');
    const btn = card.querySelector('button.form-chip-remove');
    if(removing){
      // Guard: if ingredient is used in any meal, require unlink first
      const used = !!(window.menuData?.mealIngredients?.some(mi => (mi.fields?.Ingredients||[]).some(id=>String(id)===String(ingredientId))));
      if(used){
        if(window.UIUtils) UIUtils.showAlert('Cannot delete: ingredient is used in one or more meals. Remove it from meals first and save.', 'warning', 'menuplan-alert');
        else window.alert('Cannot delete: ingredient is used in one or more meals. Remove it from meals first and save.');
        return;
      }
      // Revert any unsaved field edits
      if(nameInput){
        nameInput.disabled = true;
        nameInput.classList.remove('dirty');
      }
      selects.forEach(sel=>{
        const initial = sm.initialValues[sel.id];
        if(initial !== undefined) sel.value = initial;
        sel.disabled = true;
        sel.classList.remove('dirty');
      });
      // Clear field dirty flags for this ingredient
      Array.from(sm.dirtyKeys).filter(k=>k.includes(ingredientId) && !k.startsWith('ingredient-delete-')).forEach(k=>sm.clearDirty(k));
      // Mark delete dirty flag
      sm.markDirty(deleteKey);
      card.classList.add('pending-soft-delete');
      card.classList.add('dirty'); // visual emphasis
      if(btn){ btn.textContent='↺'; btn.title='Undo remove'; }
    } else {
      // Undo removal
      sm.clearDirty(deleteKey);
      card.classList.remove('pending-soft-delete');
      card.classList.remove('dirty');
      if(nameInput){ nameInput.disabled=false; }
      selects.forEach(sel=> sel.disabled=false);
      if(btn){ btn.textContent='×'; btn.title='Remove ingredient'; }
    }
    updateSaveButtonVisibility();
  }

  function toggleRemoveMeal(mealId){
    const card = document.querySelector(`.form-record-item[data-meal-id="${mealId}"]`);
    if(!card) return;
  const deleteKey = 'meal-delete-' + mealId;
  // Prefer state to decide current toggle state; fallback to DOM class for legacy
  const isMarkedForDelete = sm.dirtyKeys.has(deleteKey) || card.classList.contains('pending-soft-delete');
  const removing = !isMarkedForDelete; // true when first clicking X; false when undoing
    const nameInput = card.querySelector('input.meal-name-input');
  const selects = card.querySelectorAll('.form-record-details select, .form-record-details .form-chip-add-button, .form-record-details input.form-chip-qty-input');
  if(removing){
      // Guard: if persisted meal has any linked timeslots, cooks, or ingredients, require unlink & save first
      const meal = window.menuData?.meals?.find(m=>String(m.id)===String(mealId));
      if(meal){
        const hasTimes = !!(meal.fields?.Timeslot && (Array.isArray(meal.fields.Timeslot)? meal.fields.Timeslot.length>0 : true));
        const hasCook = !!(meal.fields?.Cook && (Array.isArray(meal.fields.Cook)? meal.fields.Cook.length>0 : true));
        const hasIngredients = !!(window.menuData?.mealIngredients?.some(mi => (mi.fields?.Meals||[]).some(id=>String(id)===String(mealId)) && (mi.fields?.Ingredients||[]).length>0));
        if(hasTimes || hasCook || hasIngredients){
      // Show a warning message inside this meal card instead of a global alert
  const msg = 'Remove all linked Times, Cooks, and Ingredients from this meal and save changes, then delete the meal.';
  // Use error style so it matches validation/error visual language (red) rather than generic warning (yellow)
  showMealCardAlert(card, msg, 'error');
          return; // do not soft-delete yet
        }
      }
    // Clear any previous inline alert when proceeding
    const prior = card.querySelector('.meal-card-alert');
    if(prior) prior.remove();
      if(nameInput){
        const initial = sm.initialValues[nameInput.id];
        if(initial !== undefined) nameInput.value = initial;
        nameInput.disabled = true;
        nameInput.classList.remove('dirty');
      }
      selects.forEach(el=>{
        if(el.tagName==='SELECT'){
          // no-op on value; just disable
        }
        el.disabled = true;
      });
      // Clear field dirty flags for this meal (excluding delete)
      Array.from(sm.dirtyKeys).filter(k=>k.includes(mealId) && !k.startsWith('meal-delete-')).forEach(k=>sm.clearDirty(k));
      // Clear pending additions/removals for this meal to avoid payload noise
      ['ingredients','timeslot','cook'].forEach(cat=>{
        if(sm.pending.additions[cat]) delete sm.pending.additions[cat][mealId];
        if(sm.pending.removals[cat]) delete sm.pending.removals[cat][mealId];
      });
      sm.pending.bulkRemovals?.ingredients?.delete?.(mealId);
      sm.markDirty(deleteKey);
      card.classList.add('pending-soft-delete');
      card.classList.add('dirty');
      const btn = card.querySelector('.meal-remove-btn');
      if(btn){ btn.textContent='↺'; btn.title='Undo remove'; }
    } else {
      sm.clearDirty(deleteKey);
      card.classList.remove('pending-soft-delete');
      card.classList.remove('dirty');
      // Remove any inline alert on undo
      const prior = card.querySelector('.meal-card-alert');
      if(prior) prior.remove();
      if(nameInput){ nameInput.disabled=false; }
      selects.forEach(el=> el.disabled=false);
      const btn = card.querySelector('.meal-remove-btn');
      if(btn){ btn.textContent='×'; btn.title='Remove meal'; }
    }
    updateSaveButtonVisibility();
  }

  // Inline alert helper for meal cards
  function showMealCardAlert(card, message, type='warning'){
    if(!card) return;
    let el = card.querySelector('.meal-card-alert');
    if(!el){
      el = document.createElement('div');
      el.className = 'meal-card-alert';
      el.setAttribute('role','alert');
      // Try to place after details; else append to card
      const details = card.querySelector('.form-record-details');
      if(details && details.parentElement === card){
        card.insertBefore(el, details.nextSibling);
      } else {
        card.appendChild(el);
      }
    }
    el.textContent = message;
    // Apply variant classes and remove previous ones
    el.classList.remove('warning','error','success','info');
    if(type) el.classList.add(type);
  }

  async function deleteIngredient(ingredientId){
    try {
      const ing = window.availableIngredients?.find(i=>i.id===ingredientId);
      if(!ing){ UIUtils.showAlert('Ingredient not found','error','menuplan-alert'); return; }
      const used = window.menuData?.mealIngredients?.some(mi => (mi.fields.Ingredients||[]).includes(ingredientId));
      if(used){ UIUtils.showAlert('Cannot delete: ingredient is used in one or more meals. Remove it from meals first.','warning','menuplan-alert'); return; }
      if(!confirm(`Delete ingredient "${ing.fields.Name}"? This cannot be undone.`)) return;
      if(window.EventBus) EventBus.emit('menuplan:ingredient:delete:start', { id: ingredientId });
      const card = document.querySelector(`.form-record-item[data-ingredient-id="${ingredientId}"]`);
      card && card.classList.add('pending-delete');
      const api = window.MenuPlanAPI;
      await api.deleteIngredient(ingredientId);
      if(window.availableIngredients){ window.availableIngredients = window.availableIngredients.filter(i=>i.id!==ingredientId); }
      if(window.menuData){ window.menuData.ingredients = window.menuData.ingredients.filter(i=>i.id!==ingredientId); }
      card && card.remove();
      if(window.MenuPlanChips) MenuPlanChips.populateIngredientSelects();
      UIUtils.showAlert('Ingredient deleted.','success','menuplan-alert');
      if(window.EventBus) EventBus.emit('menuplan:ingredient:delete:success', { id: ingredientId });
      if(window.MenuPlanCache){ MenuPlanCache.invalidateAll(); }
    } catch(e){
      console.error('deleteIngredient failed', e);
      UIUtils.showApiError(e, 'Failed to delete ingredient','menuplan-alert');
      if(window.EventBus) EventBus.emit('menuplan:ingredient:delete:error', { id: ingredientId, error: e });
    }
  }

  // Export debug helpers (optional)
  // Expose dirty check helpers for other modules
  window.checkIngredientDirtyState = checkIngredientDirtyState;
  window.checkTimeslotDirtyState = checkTimeslotDirtyState;
  window.checkCookDirtyState = checkCookDirtyState;
  window.updateSaveButtonVisibility = updateSaveButtonVisibility;
  // ---- Global Save All (aggregator) ----
  function ensureGlobalSaveBar(){
    if(document.getElementById('menuplan-global-save-bar')) return;
    const bar = document.createElement('div');
    bar.id = 'menuplan-global-save-bar';
    bar.style.cssText = 'position:fixed;left:0;right:0;bottom:0;display:none;z-index:1000;background:#1f2937;color:#fff;padding:8px 16px;box-shadow:0 -2px 6px rgba(0,0,0,.2);font-size:14px;font-family:system-ui,-apple-system,BlinkMacSystemFont;';
    bar.innerHTML = '<div style="display:flex;align-items:center;justify-content:space-between;gap:1rem;max-width:1400px;margin:0 auto;">\n      <span id="menuplan-global-save-status">You have unsaved changes.</span>\n      <div style="display:flex;align-items:center;gap:.5rem;">\n        <button type="button" id="save-all-button" class="form-submit-button" style="padding:.5rem 1rem;">Save All Changes</button>\n        <button type="button" id="discard-all-button" class="form-chip-remove" title="Discard unsaved changes" style="width:auto;padding:.5rem .75rem;">Discard</button>\n      </div>\n    </div>';
    document.body.appendChild(bar);
    document.getElementById('save-all-button').addEventListener('click', saveAllMenuPlanChanges);
    document.getElementById('discard-all-button').addEventListener('click', ()=>{
      if(confirm('Discard ALL unsaved changes? This will reload the current menu plan.')){ location.reload(); }
    });
  }

  // Inject minimal styles for deleted placeholder chips if not present
  function ensureDeletionStyles(){
    if(document.getElementById('menuplan-deletion-styles')) return;
    const style = document.createElement('style');
    style.id='menuplan-deletion-styles';
    style.textContent = `
    .form-chip-deleted{background:rgba(220,53,69,.08);border:1px dashed rgba(220,53,69,.7);color:#b30015;padding:2px 4px;display:inline-flex;align-items:center;justify-content:center;min-width:28px;min-height:28px;border-radius:4px;font-size:14px;}
    .form-chip-deleted .form-chip-undo-remove{background:none;border:none;color:#b30015;cursor:pointer;font-size:16px;line-height:1;padding:0 4px;}
    .form-chip-deleted .form-chip-undo-remove:hover{color:#fff;background:#dc3545;border-radius:4px;}
    .form-chips-container.dirty .form-chip-deleted{animation:mpPulse 1.6s ease-in-out infinite;}
    @keyframes mpPulse{0%{opacity:1}50%{opacity:.55}100%{opacity:1}}
    `;
    document.head.appendChild(style);
  }
  function anyMenuDirty(){
    const keys = window.stateManager ? Array.from(window.stateManager.dirtyKeys) : [];
    return keys.some(k=>k.startsWith('meal-') || k.startsWith('ingredient-'));
  }
  function updateGlobalSaveBar(){
    let bar = document.getElementById('menuplan-global-save-bar');
    if(!bar){
      // Create it on-demand if for some reason DOMContentLoaded timing missed
      try { ensureGlobalSaveBar(); bar = document.getElementById('menuplan-global-save-bar'); } catch(_){ return; }
    }
    const hasDirty = anyMenuDirty();
    bar.style.display = hasDirty? 'block':'none';
    if(!hasDirty) return;
    // Validation gate: if new ingredient row exists & partially filled (some but not all required) disable save-all
    const nameEl = document.getElementById('ingredient-name-new');
    const unitEl = document.getElementById('ingredient-unit-new');
    const catEl = document.getElementById('ingredient-category-new');
    const saveAllBtn = document.getElementById('save-all-button');
    const statusEl = document.getElementById('menuplan-global-save-status');
    if(saveAllBtn && statusEl){
      let disable = false;
      if(nameEl || unitEl || catEl){
        const name = (nameEl?.value||'').trim();
        const unit = unitEl?.value||'';
        const category = catEl?.value||'';
        const any = name || unit || category;
        const all = name && unit && category;
        if(any && !all){ disable = true; }
      }
      saveAllBtn.disabled = disable;
      if(disable){
        statusEl.textContent = 'Complete new ingredient Name, Unit & Category to enable saving.';
      } else if(!statusEl.textContent || /Complete new ingredient/i.test(statusEl.textContent)) {
        statusEl.textContent = 'You have unsaved changes.';
      }
    }
  }
  async function saveAllMenuPlanChanges(){
    const barBtn = document.getElementById('save-all-button');
    const statusEl = document.getElementById('menuplan-global-save-status');
    if(!anyMenuDirty()) return;
    barBtn.disabled = true; const priorText = barBtn.textContent; barBtn.textContent='Saving...';
    statusEl.textContent='Saving all changes...';
    try {
      const keys = Array.from(window.stateManager.dirtyKeys);
      const ingredientDirty = keys.some(k=>k.startsWith('ingredient-'));
      const mealDirty = keys.some(k=>k.startsWith('meal-'));
      let ingredientResult = { skipped:true };
      let mealResult = { skipped:true };
      if(ingredientDirty){ ingredientResult = await saveIngredientChanges(); }
      // Only proceed to meals if ingredient save did not produce blocking errors
      if(mealDirty && ingredientResult && (ingredientResult.success || ingredientResult.skipped)){
        mealResult = await saveMealChanges();
      } else if(mealDirty && ingredientResult && ingredientResult.errors && ingredientResult.errors.length){
        // show info that meals were skipped
      }
      // Build summary
      let summary = [];
      if(ingredientResult.success) summary.push('Ingredients ✓');
      else if(!ingredientResult.skipped) summary.push('Ingredients ✕');
      if(mealResult.success) summary.push('Meals ✓');
      else if(!mealResult.skipped) summary.push('Meals ✕');
      if(summary.length){
        UIUtils.showAlert(summary.join(' | '), (ingredientResult.success && mealResult.success)? 'success' : (ingredientResult.errors?.length || mealResult.errors?.length ? 'warning':'info'), 'menuplan-alert');
      }
    } catch(e){
      console.error('saveAllMenuPlanChanges failed', e);
      UIUtils.showApiError(e, 'Failed to save all changes.', 'menuplan-alert');
    } finally {
      barBtn.disabled = false; barBtn.textContent = priorText;
      updateGlobalSaveBar();
    }
  }
  // Ensure bar after DOM interactive (attachGlobals already scheduled on DOMContentLoaded)
  document.addEventListener('DOMContentLoaded', ()=>{ ensureGlobalSaveBar(); });

  // Export aggregator + helpers
  window.saveAllMenuPlanChanges = saveAllMenuPlanChanges;
  window.updateGlobalSaveBar = updateGlobalSaveBar;
  window.MenuPlanApp = { loadMenuPlan, renderMenuPlanInterface, saveMealChanges, saveIngredientChanges, saveAllMenuPlanChanges };
})(window);
