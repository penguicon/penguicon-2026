// Rendering extraction for menu plan UI (Batch B step 1)
// Provides pure rendering helpers without side-effects other than returning HTML strings.
(function(global){
  const Rendering = {
    buildMainHTML(data, groceryList){
      // Detect duplicate meal and ingredient names (case-insensitive, trimmed)
      const dedupe = (arr, getter)=>{
        const counts = new Map();
        arr.forEach(rec=>{
          try {
            const raw = getter(rec);
            if(!raw) return; // skip falsy/empty
            const name = String(raw).trim();
            if(!name) return;
            const key = name.toLowerCase();
            counts.set(key, { name, count: (counts.get(key)?.count||0)+1 });
          } catch(_){}
        });
        return [...counts.values()].filter(o=>o.count>1).map(o=>o.name).sort((a,b)=>a.toLowerCase().localeCompare(b.toLowerCase()));
      };
      const duplicateMealNames = dedupe(data.meals||[], m=>m?.fields?.Name);
      const duplicateIngredientNames = dedupe(data.ingredients||[], i=>i?.fields?.Name);
      const duplicateHtmlParts = [];
      if(duplicateMealNames.length){
        duplicateHtmlParts.push(`<p><strong>Duplicate Meal Names:</strong> ${duplicateMealNames.join(', ')}</p>`);
      }
      if(duplicateIngredientNames.length){
        duplicateHtmlParts.push(`<p><strong>Duplicate Ingredient Names:</strong> ${duplicateIngredientNames.join(', ')}</p>`);
      }
      const duplicatesHtml = duplicateHtmlParts.join('');
    return `\n      <div class="form-records-container">\n        <h2>Menu Planning Interface</h2>\n        <div id="menuplan-main-alert" class="form-alert" style="display:none;"></div>\n        <div class="form-field-container" style="display:flex;flex-direction:row;flex-wrap:wrap;align-items:flex-start;">\n          <div class="form-field-label" style="margin-right:1rem;">Summary</div>\n          <p style="margin-right:1rem;"><strong>Registered Attendees:</strong> ${data.attendeeCount}</p>\n          <p style="margin-right:1rem;"><strong>Total Meals:</strong> ${data.meals.length}</p>\n          <p style="margin-right:1rem;"><strong>Unique Ingredients:</strong> ${data.ingredients.length}</p>${duplicatesHtml}\n        </div>\n        <div class="form-field-container">\n          <div class="form-field-label">Planned Meals</div>\n          ${Rendering.renderMealsList(data.meals, data.mealIngredients, data.ingredients)}\n          <button class="form-save-button" onclick="saveMealChanges()" id="save-meals-button" style="display:none;margin-top:20px;">Save Changes</button>\n        </div>\n        <div class="form-field-container">\n          <div class="form-field-label">Calculator</div>\n          ${Rendering.renderCalculatorCard()}\n        </div>\n        <div class="form-field-container">\n          <div class="form-field-label">Ingredients</div>\n          ${Rendering.renderIngredientsList(data.ingredients)}\n          <button class="form-save-button" onclick="saveIngredientChanges()" id="save-ingredients-button" style="display:none;margin-top:20px;">Save Ingredient Changes</button>\n        </div>\n        <div class="form-field-container">\n          <div class="form-field-label">Grocery Shopping List</div>\n          <p>Quantities calculated for ${data.attendeeCount} attendees</p>\n          ${Rendering.renderGroceryList(groceryList)}\n        </div>\n      </div>`;
    return `\n      <div class="form-records-container">\n        <h2>Menu Planning Interface</h2>\n        <div id="menuplan-main-alert" class="form-alert" style="display:none;"></div>\n        <div class="form-field-container" style="display:flex;flex-direction:row;flex-wrap:wrap;align-items:flex-start;">\n          <div class="form-field-label" style="margin-right:1rem;">Summary</div>\n          <p style="margin-right:1rem;"><strong>Registered Attendees:</strong> ${data.attendeeCount}</p>\n          <p style="margin-right:1rem;"><strong>Total Meals:</strong> ${data.meals.length}</p>\n          <p style="margin-right:1rem;"><strong>Unique Ingredients:</strong> ${data.ingredients.length}</p>${duplicatesHtml}\n        </div>\n        <div class="form-field-container">\n          <div class="form-field-label">Planned Meals</div>\n          ${Rendering.renderMealsList(data.meals, data.mealIngredients, data.ingredients)}\n          <button class="form-save-button" onclick="saveMealChanges()" id="save-meals-button" style="display:none;margin-top:20px;">Save Changes</button>\n        </div>\n        <div class="form-field-container">\n          <div class="form-field-label">Calculator</div>\n          ${Rendering.renderCalculatorCard()}\n        </div>\n        <div class="form-field-container">\n          <div class="form-field-label">Ingredients</div>\n          ${Rendering.renderIngredientsList(data.ingredients)}\n          <button class="form-save-button" onclick="saveIngredientChanges()" id="save-ingredients-button" style="display:none;margin-top:20px;">Save Ingredient Changes</button>\n        </div>\n        <div class="form-field-container">\n          <div class="form-field-label">Grocery Shopping List</div>\n          <p>Quantities calculated for ${data.attendeeCount} attendees</p>\n          ${Rendering.renderGroceryList(groceryList)}\n        </div>\n      </div>`;
    },
    renderCalculatorCard(){
      const mealId = 'calc-meal';
      // Name input (no dirty tracking for calculator)
      const nameField = 'calc-meal-name';
      const servesField = 'calc-serves';
      const titleHtml = `
        <div class="form-record-title" style="display:grid;grid-template-columns:1fr;column-gap:.75rem;align-items:center;">
          <input class="form-input meal-name-input form-record-title-input" id="${nameField}" name="${nameField}" value="" placeholder="Meal Name" />
        </div>`;
      const servesHtml = `
        <div class="form-record-section">
          <label for="${servesField}" class="form-field-label" style="margin-bottom:.5rem;">Serves this many:</label>
          <input class="form-input" id="${servesField}" name="${servesField}" type="number" inputmode="numeric" step="1" min="1" placeholder="e.g. 12" />
        </div>`;
      const ingredientsSection = Rendering.sectionChips('Ingredients', '<div class="form-chips-empty">No ingredients</div>', mealId);
  const buttonHtml = `<div style="margin-top:12px;display:flex;justify-content:flex-end;"><button id="calc-calc-btn" class="form-save-button" type="button" disabled>Calculate per-person</button></div>`;
      return `<div class="form-record-item calculator-card" data-calculator="1" data-meal-id="${mealId}">
        ${titleHtml}
        <div class="form-record-details">
          ${servesHtml}
          ${ingredientsSection}
        </div>
        ${buttonHtml}
      </div>`;
    },
    renderGroceryList(items){
      if(!items.length) return '<p>No ingredients found.</p>';
      const grouped = items.reduce((acc,it)=>{ (acc[it.category]=acc[it.category]||[]).push(it); return acc; }, {});
      return Object.entries(grouped).map(([cat,list])=>`<div class="form-record-item"><div class="form-record-title">${cat}</div><ul>${list.map(it=>`<li>${it.quantity} ${it.unit} ${it.name}</li>`).join('')}</ul></div>`).join('');
    },
    renderMealsList(meals, mealIngredients, ingredients){
      // Sort meals by the start time of their first linked Timeslot (chronological)
      // Meals without any parseable timeslot start will be placed last, then by name.
      const tsById = new Map((window.availableTimeslots||[]).map(ts=>[String(ts.id), ts]));
      const parseTs = (val)=>{
        if(val==null) return NaN;
        if(typeof val === 'number'){
          // Heuristic: treat seconds vs ms
          const ms = val < 1e12 ? (val>1e9 ? val*1000 : NaN) : val;
          const d = isNaN(ms)? NaN : new Date(ms);
          const t = d instanceof Date ? d.getTime() : NaN;
          return Number.isFinite(t) ? t : NaN;
        }
        if(typeof val === 'string'){
          const t = Date.parse(val);
          return Number.isNaN(t) ? NaN : t;
        }
        return NaN;
      };
      const getTimeslotStart = (ts)=>{
        if(!ts || !ts.fields) return NaN;
        const f = ts.fields;
        // Prefer common start keys first
        const preferred = ['Start','Start Time','Start time','StartDate','Start Date','Start Datetime','Start datetime','Datetime','Date','Start (ISO)','Start (UTC)'];
        for(const k of preferred){ if(k in f){ const t = parseTs(f[k]); if(Number.isFinite(t)) return t; } }
        // Next: any field name containing 'start'
        for(const k of Object.keys(f)){
          if(/start/i.test(k)){ const t = parseTs(f[k]); if(Number.isFinite(t)) return t; }
        }
        // Finally: any parseable datetime among string/number fields
        let best = NaN;
        for(const k of Object.keys(f)){
          const v = f[k];
          if(typeof v==='string' || typeof v==='number'){
            const t = parseTs(v);
            if(Number.isFinite(t) && (!Number.isFinite(best) || t < best)) best = t;
          }
        }
        return best;
      };
      const mealFirstStart = (meal)=>{
        const ids = meal?.fields?.Timeslot ? (Array.isArray(meal.fields.Timeslot)? meal.fields.Timeslot : [meal.fields.Timeslot]) : [];
        let best = NaN;
        ids.forEach(id=>{
          const ts = tsById.get(String(id));
          const t = getTimeslotStart(ts);
          if(Number.isFinite(t) && (!Number.isFinite(best) || t < best)) best = t;
        });
        return best;
      };
      const byName = (a,b)=>{
        const an = (a?.fields?.Name||'').toLowerCase();
        const bn = (b?.fields?.Name||'').toLowerCase();
        return an.localeCompare(bn);
      };
      const sorted = [...meals].sort((a,b)=>{
        const ta = mealFirstStart(a);
        const tb = mealFirstStart(b);
        const aHas = Number.isFinite(ta);
        const bHas = Number.isFinite(tb);
        if(aHas && bHas){ if(ta!==tb) return ta - tb; return byName(a,b); }
        if(aHas && !bHas) return -1; // meals with times go before those without
        if(!aHas && bHas) return 1;
        return byName(a,b);
      });
      return sorted.map(meal => Rendering.buildMealCard(meal, mealIngredients, ingredients)).join('');
    },
    buildMealCard(meal, mealIngredients, ingredients){
      const mealName = meal.fields.Name || 'Unnamed Meal';
      const ingredientNames = Rendering.collectMealIngredientNames(meal, mealIngredients, ingredients);
      const fieldName = `meal-name-${meal.id}`;
      setTimeout(()=>{ if(window.stateManager) window.stateManager.registerField(fieldName, mealName); },0);
  return `<div class="form-record-item" data-meal-id="${meal.id}">\n        <div class="form-record-title" style="display:grid;grid-template-columns:1fr 40px;column-gap:.75rem;align-items:center;">\n          <input class="form-input meal-name-input form-record-title-input" id="${fieldName}" name="${fieldName}" value="${mealName}" data-meal-id="${meal.id}" data-field="Name" onchange="markFieldDirty(this)" onkeypress="handleEnterKey(event,this)" placeholder="Meal Name" />\n          <button class="form-chip-remove meal-remove-btn" type="button" title="Remove meal" onclick="toggleRemoveMeal('${meal.id}')" style="width:32px;height:32px;line-height:1;">×</button>\n        </div>\n        <div class="form-record-details">\n          ${Rendering.sectionChips('Timeslot', Rendering.renderTimeslotChips(meal), meal.id)}\n          ${Rendering.sectionChips('Cook', Rendering.renderCookChips(meal), meal.id)}\n          ${Rendering.sectionChips('Ingredients', Rendering.renderIngredientChips(ingredientNames, meal.id), meal.id)}\n        </div>\n      </div>`;
    },
    sectionChips(fieldType, chipsHtml, mealId){
      const selId = `select-${fieldType.toLowerCase()}-${mealId}`;
      return `<div class="form-record-section"><div class="form-chips-container" data-meal-id="${mealId}" data-field="${fieldType}"><strong>${fieldType==='Ingredients'? 'Ingredients:' : fieldType+':'} </strong>${chipsHtml}</div><div class="form-chip-add-section"><select id="${selId}" name="${selId}" class="form-chip-select" data-meal-id="${mealId}" data-field="${fieldType}"><option value="">Select ${fieldType.toLowerCase()} to add...</option></select><button class="form-chip-add-button" type="button" data-meal-id="${mealId}" data-field="${fieldType}" disabled><span class="form-chip-add-icon">+</span></button></div></div>`;
    },
    collectMealIngredientNames(meal, mealIngredients, ingredients){
      return mealIngredients.filter(mi => mi.fields.Meals && mi.fields.Meals.includes(meal.id))
        .flatMap(mi => (mi.fields.Ingredients||[]).map(id => { const ing = ingredients.find(i=>i.id===id); return ing? ing.fields.Name : 'Unknown ingredient'; }))
        .filter((n,i,a)=>a.indexOf(n)===i);
    },
    renderTimeslotChips(meal){
      const ids = meal.fields.Timeslot ? (Array.isArray(meal.fields.Timeslot)?meal.fields.Timeslot:[meal.fields.Timeslot]) : [];
      const names = meal.fields['Timeslotname (from Timeslot)'] || [];
      if(!ids.length) return '<div class="form-chips-empty">No time assigned</div>';
      const namesArr = Array.isArray(names)? names: [names];
      return ids.map((id,i)=>`<div class="form-chip" data-record-id="${id}"><span class="form-chip-text">${namesArr[i]||`Timeslot ID: ${id}`}</span><button class="form-chip-remove" onclick="removeRecordFromMeal('${meal.id}','Timeslot','${id}')" type="button" title="Remove timeslot">×</button></div>`).join('');
    },
    renderCookChips(meal){
      const ids = meal.fields.Cook ? (Array.isArray(meal.fields.Cook)?meal.fields.Cook:[meal.fields.Cook]) : [];
      const names = meal.fields['Name (from Cook)'] || [];
      if(!ids.length) return '<div class="form-chips-empty">No cook assigned</div>';
      const namesArr = Array.isArray(names)? names: [names];
      return ids.map((id,i)=>`<div class="form-chip" data-record-id="${id}"><span class="form-chip-text">${namesArr[i]||`Cook ID: ${id}`}</span><button class="form-chip-remove" onclick="removeRecordFromMeal('${meal.id}','Cook','${id}')" type="button" title="Remove cook">×</button></div>`).join('');
    },
    renderIngredientChips(names, mealId){
      if(!names||!names.length) return '<div class="form-chips-empty">No ingredients</div>';
      return names.map(n=>{
        const ing = (window.availableIngredients||[]).find(i=> (i.fields?.Name||'')===n);
        const unit = ing?.fields?.Unit || '';
        const id = ing?.id || '';
        // Look up per-person amount from linking table record (Meal Ingredients)
        let ppa = '';
        try {
          const link = (window.menuData?.mealIngredients||[]).find(mi =>
            (mi.fields?.Meals||[]).some(mid=>String(mid)===String(mealId)) &&
            (mi.fields?.Ingredients||[]).some(iid=>String(iid)===String(id))
          );
          if(link && link.fields && (link.fields['Per Person Amount']!==undefined && link.fields['Per Person Amount']!==null)){
            const v = Number(link.fields['Per Person Amount']);
            if(!Number.isNaN(v)) ppa = String(v);
          }
        } catch(_){}
  const inputId = `meal-ppamount-${mealId}-${id}`;
  // Register field initial value for dirty tracking only for real meals, not calculator
  if(window.stateManager && inputId && String(mealId) !== 'calc-meal'){
    window.stateManager.registerField(inputId, ppa);
  }
  // onchange + oninput so typing marks dirty immediately
  return `<div class="form-chip" data-ingredient-id="${id}" data-ingredient-name="${n}"><span class="form-chip-text">${n}</span><input class="form-chip-qty-input" id="${inputId}" name="${inputId}" data-meal-id="${mealId}" data-ingredient-id="${id}" type="number" inputmode="decimal" step="1" min="0" placeholder="0" aria-label="Quantity for ${n}" value="${ppa}" onchange="markFieldDirty(this)" oninput="markFieldDirty(this)" /><span class="form-chip-unit">${unit}</span><button class="form-chip-remove" onclick="removeIngredientFromMeal('${mealId}','${n}')" type="button" title="Remove ingredient">×</button></div>`;
      }).join('');
    },
    renderIngredientsList(ingredients){
      if(!ingredients?.length) return '<p>No ingredients found.</p>';
      // Group by category by sorting using the configured category order, then by name
      const categoryOrder = (window.MenuPlanConstants && Array.isArray(MenuPlanConstants.Categories))
        ? MenuPlanConstants.Categories
        : ['Produce','Protein','Dairy And Refrigerated','Frozen','Bulk Staples Like Pasta Rice Or Peas','Canned And Jarred','Flour And Milled Grains','Bakery','Seasonings And Sweeteners','Oils And Vinegars','Snacks Nuts And Dried Fruit','Condiments And Sauces','Beverages','Other'];
      const getCatIndex = (cat)=>{
        const idx = categoryOrder.indexOf(cat || '');
        return idx === -1 ? categoryOrder.length : idx;
      };
      const sorted = [...ingredients].sort((a,b)=>{
        const aCat = a?.fields?.Category || '';
        const bCat = b?.fields?.Category || '';
        const catCmp = getCatIndex(aCat) - getCatIndex(bCat);
        if(catCmp !== 0) return catCmp;
        const aName = (a?.fields?.Name || '').toLowerCase();
        const bName = (b?.fields?.Name || '').toLowerCase();
        return aName.localeCompare(bName);
      });
      return sorted.map(ing => Rendering.buildIngredientCard(ing)).join('');
    },
    buildIngredientCard(ing){
      const name = ing.fields.Name || 'Unnamed Ingredient';
      const unit = ing.fields.Unit || '';
      const category = ing.fields.Category || '';
      const nameField=`ingredient-name-${ing.id}`;
      const unitField=`ingredient-unit-${ing.id}`;
      const categoryField=`ingredient-category-${ing.id}`;
      setTimeout(()=>{ if(window.stateManager){ window.stateManager.registerField(nameField,name); window.stateManager.registerField(unitField,unit); window.stateManager.registerField(categoryField,category);} },0);
  return `<div class=\"form-record-item ingredient-card\" data-ingredient-id=\"${ing.id}\">\n        <div class=\"ingredient-grid\" style=\"display:grid;grid-template-columns:repeat(5,minmax(0,1fr)) 40px;column-gap:.75rem;row-gap:.5rem;align-items:start;\">\n          <div class=\"form-field-container name-cell\" style=\"grid-column:1 / span 4;min-width:0;\"><input class=\"form-input ingredient-name-input\" id=\"${nameField}\" name=\"${nameField}\" value=\"${name}\" data-ingredient-id=\"${ing.id}\" data-field=\"Name\" onchange=\"markFieldDirty(this)\" onkeypress=\"handleEnterKey(event,this)\" placeholder=\"Ingredient Name\" style=\"width:100%;\" /></div>\n          <div class=\"form-field-container unit-cell\" style=\"grid-column:5 / span 2;grid-row:1;white-space:nowrap;min-width:0;\">${Rendering.unitSelect(unitField, unit, ing.id)}</div>\n          <div class=\"form-field-container category-cell\" style=\"grid-column:1 / span 5;grid-row:2;min-width:0;\">${Rendering.categorySelect(categoryField, category, ing.id)}</div>\n          <div class=\"form-field-container btn-cell\" style=\"grid-column:6;grid-row:2;display:flex;align-items:center;justify-content:flex-end;\"><button type=\"button\" class=\"form-chip-remove ingredient-remove-btn\" title=\"Remove ingredient\" onclick=\"toggleRemoveIngredient('${ing.id}')\" style=\"width:32px;height:32px;line-height:1;\">×</button></div>\n        </div>\n      </div>`;
    },
    unitSelect(id, value, ingId){
      const options = (window.MenuPlanConstants ? MenuPlanConstants.Units : ['grams (g)','kilograms (kg)','ounces (oz)','pounds (lb)','milliliters (ml)','liters (L)','cups','tablespoons (tbsp)','teaspoons (tsp)','each (whole item)']);
      return `<select class="form-select ingredient-unit-select" id="${id}" name="${id}" data-ingredient-id="${ingId}" data-field="Unit" onchange="markFieldDirty(this)">`+
        `<option value="">Select unit...</option>`+
        options.map(o=>`<option value="${o}" ${o===value?'selected':''}>${o}</option>`).join('')+`</select>`;
    },
    categorySelect(id, value, ingId){
      const options = (window.MenuPlanConstants ? MenuPlanConstants.Categories : ['Produce','Protein','Dairy And Refrigerated','Frozen','Bulk Staples Like Pasta Rice Or Peas','Canned And Jarred','Flour And Milled Grains','Bakery','Seasonings And Sweeteners','Oils And Vinegars','Snacks Nuts And Dried Fruit','Condiments And Sauces','Beverages']);
      return `<select class="form-select ingredient-category-select" id="${id}" name="${id}" data-ingredient-id="${ingId}" data-field="Category" onchange="markFieldDirty(this)">`+
        `<option value="">Select category...</option>`+
        options.map(o=>`<option value="${o}" ${o===value?'selected':''}>${o}</option>`).join('')+`</select>`;
    }
  };
  global.MenuPlanRendering = Rendering;
})(window);
