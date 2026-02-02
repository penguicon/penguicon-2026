const fetch = require("node-fetch");
const R = require("./_utils/response");

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return R.json(405, { error: 'Method not allowed' });
  }

  const apiKey = process.env.AIRTABLE_ACCESS_TOKEN;
  const baseId = process.env.AIRTABLE_BASE_ID;

  try {
  let parsed;
  try { parsed = JSON.parse(event.body); } catch(parseErr){
    console.error('updateMeal: invalid JSON body', parseErr, event.body);
    return R.badRequest('Invalid JSON body');
  }
  const { updates, recordRemovals, ingredientRemovals, ingredientAdditions, ingredientAmounts, timeslotAdditions, timeslotRemovals, cookAdditions, cookRemovals } = parsed;
  console.log('updateMeal: incoming payload summary', {
    updatesLen: updates?.length || 0,
    recordRemovalsLen: recordRemovals?.length || 0,
    ingredientRemovalsLen: ingredientRemovals?.length || 0,
    ingredientAdditionsLen: ingredientAdditions?.length || 0,
    ingredientAmountsLen: ingredientAmounts?.length || 0,
    timeslotAdditionsLen: timeslotAdditions?.length || 0,
    timeslotRemovalsLen: timeslotRemovals?.length || 0,
    cookAdditionsLen: cookAdditions?.length || 0,
    cookRemovalsLen: cookRemovals?.length || 0
  });
    
    if ((!updates || !Array.isArray(updates) || updates.length === 0) && 
        (!recordRemovals || !Array.isArray(recordRemovals) || recordRemovals.length === 0) &&
        (!ingredientRemovals || !Array.isArray(ingredientRemovals) || ingredientRemovals.length === 0) &&
        (!ingredientAdditions || !Array.isArray(ingredientAdditions) || ingredientAdditions.length === 0) &&
  (!timeslotAdditions || !Array.isArray(timeslotAdditions) || timeslotAdditions.length === 0) &&
  (!ingredientAmounts || !Array.isArray(ingredientAmounts) || ingredientAmounts.length === 0) &&
        (!timeslotRemovals || !Array.isArray(timeslotRemovals) || timeslotRemovals.length === 0) &&
        (!cookAdditions || !Array.isArray(cookAdditions) || cookAdditions.length === 0) &&
        (!cookRemovals || !Array.isArray(cookRemovals) || cookRemovals.length === 0)) {
  console.warn('updateMeal: empty meaningful operations', parsed);
  return R.badRequest('No valid updates, removals, or additions provided');
    }

    const results = [];

    // Handle meal updates (name changes)
    if (updates && updates.length > 0) {
      const mealUpdateResults = await Promise.all(
        updates.map(async (update) => {
          const url = `https://api.airtable.com/v0/${baseId}/Meals/${update.id}`;
          
          const response = await fetch(url, {
            method: 'PATCH',
            headers: {
              'Authorization': `Bearer ${apiKey}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              fields: update.fields
            })
          });

          if (!response.ok) {
            const errorData = await response.json();
            throw new Error(`Failed to update meal ${update.id}: ${errorData.error?.message || 'Unknown error'}`);
          }

          return await response.json();
        })
      );
      results.push(...mealUpdateResults);
    }

    // Handle record removals (timeslots and cooks)
    if (recordRemovals && recordRemovals.length > 0) {
      for (const removal of recordRemovals) {
        const { mealId, fieldType, removedIds } = removal;
        
        // First get the current meal to see what records are currently linked
        const getMealUrl = `https://api.airtable.com/v0/${baseId}/Meals/${mealId}`;
        const getMealResponse = await fetch(getMealUrl, {
          headers: {
            'Authorization': `Bearer ${apiKey}`,
          }
        });

        if (getMealResponse.ok) {
          const mealData = await getMealResponse.json();
          const currentRecords = mealData.fields[fieldType] || [];
          
          // Remove the specified records
          const updatedRecords = currentRecords.filter(recordId => !removedIds.includes(recordId));
          
          // Update the meal with the new list
          const updateMealUrl = `https://api.airtable.com/v0/${baseId}/Meals/${mealId}`;
          const updateResponse = await fetch(updateMealUrl, {
            method: 'PATCH',
            headers: {
              'Authorization': `Bearer ${apiKey}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              fields: {
                [fieldType]: updatedRecords
              }
            })
          });

          if (updateResponse.ok) {
            results.push({
              mealId,
              fieldType,
              removedRecords: removedIds.length,
              message: `Removed ${removedIds.length} ${fieldType.toLowerCase()} record(s) from meal ${mealId}`
            });
          }
        }
      }
    }

    // Helper to fetch all records from a table (pagination)
    async function fetchAll(tableName){
      const all = [];
      let offset = undefined;
      let safety = 0;
      do {
        const url = `https://api.airtable.com/v0/${baseId}/${encodeURIComponent(tableName)}${offset?`?offset=${offset}`:''}`;
        const resp = await fetch(url, { headers: { 'Authorization': `Bearer ${apiKey}` } });
        if(!resp.ok){
          const err = await resp.json().catch(()=>({}));
            throw new Error(`Failed to fetch ${tableName}: ${err.error?.message || resp.status}`);
        }
        const page = await resp.json();
        if(page.records) all.push(...page.records);
        offset = page.offset;
      } while(offset && ++safety < 50);
      return all;
    }

    // Handle ingredient removals (delete MealIngredient records)
    if (ingredientRemovals && ingredientRemovals.length > 0) {
  // Start processing ingredient removals
      for (const removal of ingredientRemovals) {
        const { mealId, removeAll, removeSpecific, removeSpecificIds } = removal;
  // Processing removal for mealId: ${mealId}
        
        if (removeAll) {
          // Remove all ingredients for this meal
          const filterFormula = `SEARCH("${mealId}", ARRAYJOIN({Meals}, ",")) > 0`;
          const getMealIngredientsUrl = `https://api.airtable.com/v0/${baseId}/Meal Ingredients?filterByFormula=${encodeURIComponent(filterFormula)}`;
          
          const getMealIngredientsResponse = await fetch(getMealIngredientsUrl, {
            headers: {
              'Authorization': `Bearer ${apiKey}`,
            }
          });

          if (getMealIngredientsResponse.ok) {
            const mealIngredientsData = await getMealIngredientsResponse.json();
            
            // Delete each MealIngredient record
            for (const record of mealIngredientsData.records) {
              const deleteUrl = `https://api.airtable.com/v0/${baseId}/Meal Ingredients/${record.id}`;
              
              const deleteResponse = await fetch(deleteUrl, {
                method: 'DELETE',
                headers: {
                  'Authorization': `Bearer ${apiKey}`,
                }
              });

              if (!deleteResponse.ok) {
                const errorData = await deleteResponse.json();
                console.error(`Failed to delete meal ingredient ${record.id}:`, errorData);
              }
            }
            
            results.push({ 
              mealId, 
              removedIngredients: mealIngredientsData.records.length,
              message: `Removed all ${mealIngredientsData.records.length} ingredient associations from meal ${mealId}`
            });
          }
        } else if ((removeSpecific && removeSpecific.length > 0) || (removeSpecificIds && removeSpecificIds.length > 0)) {
          // Removing specified ingredients
          // Build list of ingredient IDs
          let ingredientIdsToRemove = Array.isArray(removeSpecificIds) ? [...removeSpecificIds] : [];
          // removeSpecificIds already provided by client when possible
          let notFoundIngredients = [];
          if(ingredientIdsToRemove.length === 0){
            // Map names -> ids with full pagination (case & trim insensitive)
            const allIngredients = await fetchAll('Ingredients');
            const nameMap = new Map();
            allIngredients.forEach(r=>{ if(r.fields?.Name) nameMap.set(r.fields.Name.trim().toLowerCase(), r.id); });
            (removeSpecific||[]).forEach(rawName=>{
              const cleaned = (rawName||'').trim().toLowerCase();
              if(!cleaned) return;
              const id = nameMap.get(cleaned);
              if(id) ingredientIdsToRemove.push(id); else notFoundIngredients.push(rawName);
            });
          }
          if(!ingredientIdsToRemove.length){
            results.push({ mealId, removedIngredients: 0, message: 'No matching ingredients found for removal', notFoundIngredients });
            continue;
          }
          // Strategy A: Filter existing in-memory fetch (broad)
          const allMealIngs = await fetchAll('Meal Ingredients');
          // Filter existing in-memory fetch (broad)
          const mealRecords = allMealIngs.filter(r=> {
            const mealsField = r.fields?.Meals || r.fields?.Meal || [];
            return mealsField.includes(mealId);
          });
          let recordsToDelete = mealRecords.filter(r=> {
            const ingField = r.fields?.Ingredients || r.fields?.Ingredient || [];
            return ingField.some(id=> ingredientIdsToRemove.includes(id));
          });

          // Strategy B (targeted): Direct filterByFormula per chunk if broad search found none
          if(!recordsToDelete.length){
            const chunkSize = 8;
            for(let i=0;i<ingredientIdsToRemove.length;i+=chunkSize){
              const chunk = ingredientIdsToRemove.slice(i,i+chunkSize);
              // Build OR(AND(FIND(mealId,ARRAYJOIN({Meals},","))>0,FIND(ingId,ARRAYJOIN({Ingredients},","))>0), ...)
              const clauses = chunk.map(id=>`AND(FIND("${mealId}",ARRAYJOIN({Meals},","))>0,FIND("${id}",ARRAYJOIN({Ingredients},","))>0)`);
              const formula = `OR(${clauses.join(',')})`;
              const url = `https://api.airtable.com/v0/${baseId}/Meal%20Ingredients?filterByFormula=${encodeURIComponent(formula)}`;
              const resp = await fetch(url,{ headers:{ 'Authorization': `Bearer ${apiKey}` }});
              if(!resp.ok){
                const err = await resp.json().catch(()=>({}));
                // Handle targeted query failure
                continue;
              }
              const data = await resp.json();
              data.records.forEach(r=>{
                if(!recordsToDelete.find(x=>x.id===r.id)) recordsToDelete.push(r);
              });
            }
          }
          if(!recordsToDelete.length){
            results.push({ mealId, removedIngredients:0, message:'No ingredient associations matched for removal', requestedIds: ingredientIdsToRemove, notFoundIngredients });
          } else {
            for(const rec of recordsToDelete){
              const deleteUrl = `https://api.airtable.com/v0/${baseId}/Meal%20Ingredients/${rec.id}`;
              const delResp = await fetch(deleteUrl, { method:'DELETE', headers:{ 'Authorization': `Bearer ${apiKey}` }});
              if(!delResp.ok){
                const err = await delResp.json().catch(()=>({}));
                console.error('Failed to delete meal ingredient', rec.id, err);
                throw new Error(`Failed to delete meal ingredient ${rec.id}: ${err.error?.message || delResp.status}`);
              }
            }
            results.push({ mealId, removedIngredients: recordsToDelete.length, message: `Removed ${recordsToDelete.length} ingredient(s) from meal ${mealId}`, notFoundIngredients });
          }
        }
      }
  // Finished processing ingredient removals
    }

    // Handle ingredient additions (create new MealIngredient records)
    if (ingredientAdditions && ingredientAdditions.length > 0) {
      console.log('Processing ingredient additions:', ingredientAdditions);
      for (const addition of ingredientAdditions) {
        const { mealId, ingredients } = addition;
        console.log(`Processing meal ${mealId} with ingredients:`, ingredients);
        
        // Create new MealIngredient records for each ingredient
        const newMealIngredients = ingredients.map(ingredient => ({
          fields: {
            Meals: [mealId],
            Ingredients: [ingredient.id]
          }
        }));
        
        console.log('New meal ingredients to create:', newMealIngredients);
        
        if (newMealIngredients.length > 0) {
          const createUrl = `https://api.airtable.com/v0/${baseId}/Meal%20Ingredients`;
          console.log('Making request to:', createUrl);
          const createResponse = await fetch(createUrl, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${apiKey}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              records: newMealIngredients
            })
          });
          
          console.log('Airtable response status:', createResponse.status);
          const responseText = await createResponse.text();
          console.log('Airtable response body:', responseText);
          
          if (createResponse.ok) {
            const createdData = JSON.parse(responseText);
            console.log('Successfully created records:', createdData);
            results.push({
              mealId,
              addedIngredients: createdData.records.length,
              message: `Added ${createdData.records.length} ingredient(s) to meal ${mealId}`,
              ingredientNames: ingredients.map(ing => ing.name)
            });
          } else {
            const errorData = JSON.parse(responseText);
            console.error(`Failed to create meal ingredients for meal ${mealId}:`, errorData);
            results.push({
              mealId,
              error: `Failed to add ingredients to meal ${mealId}: ${errorData.error?.message || 'Unknown error'}`
            });
          }
        }
      }
    }

    // Handle Per Person Amount updates on Meal Ingredients
    if (ingredientAmounts && ingredientAmounts.length > 0) {
      // Build skip sets from ingredientRemovals to avoid recreating deleted links
      const mealsRemoveAll = new Set();
      const skipPairs = new Set(); // mealId::ingredientId pairs to skip
      if (ingredientRemovals && ingredientRemovals.length > 0) {
        // Fetch ingredients once to map names -> ids for removeSpecific
        let ingredientsMap = null;
        try {
          const ingredientsUrl = `https://api.airtable.com/v0/${baseId}/Ingredients`;
          const ingredientsResponse = await fetch(ingredientsUrl, { headers: { 'Authorization': `Bearer ${apiKey}` } });
          if (ingredientsResponse.ok) {
            const ingredientsData = await ingredientsResponse.json();
            ingredientsMap = new Map(); // name -> id
            ingredientsData.records.forEach(r => { if (r.fields?.Name) ingredientsMap.set(r.fields.Name, r.id); });
          }
        } catch(_err) {}
        for (const removal of ingredientRemovals) {
          const { mealId, removeAll, removeSpecific } = removal;
          if (removeAll) {
            mealsRemoveAll.add(mealId);
          }
          if (removeSpecific && Array.isArray(removeSpecific) && removeSpecific.length > 0 && ingredientsMap) {
            removeSpecific.forEach(name => {
              const ingId = ingredientsMap.get(name);
              if (ingId) skipPairs.add(`${mealId}::${ingId}`);
            });
          }
        }
      }
      // Build an index of existing Meal Ingredient records by mealId->ingredientId so we can PATCH
      // Fetch all Meal Ingredients once (paginate if needed)
      const allMealIngredients = [];
      let offset = undefined;
      do {
        const url = `https://api.airtable.com/v0/${baseId}/Meal%20Ingredients${offset ? `?offset=${offset}` : ''}`;
        const resp = await fetch(url, { headers: { 'Authorization': `Bearer ${apiKey}` } });
        if (!resp.ok) {
          const err = await resp.json();
          throw new Error(`Failed to fetch Meal Ingredients for PPA update: ${err.error?.message || 'Unknown error'}`);
        }
        const page = await resp.json();
        allMealIngredients.push(...page.records);
        offset = page.offset;
      } while (offset);

      const index = new Map(); // key: mealId::ingredientId -> record
      for (const rec of allMealIngredients) {
        const meals = rec.fields?.Meals || [];
        const ings = rec.fields?.Ingredients || [];
        for (const m of meals) {
          for (const ing of ings) {
            index.set(`${m}::${ing}`, rec);
          }
        }
      }

      // Group payloads per record to create minimal patches
      const patchRecords = [];
      const createRecords = [];
      for (const item of ingredientAmounts) {
        const { mealId, ingredientId, amount } = item;
        if (mealsRemoveAll.has(mealId) || skipPairs.has(`${mealId}::${ingredientId}`)) {
          continue; // do not upsert PPA for removed associations
        }
        const key = `${mealId}::${ingredientId}`;
        const existing = index.get(key);
        if (existing) {
          patchRecords.push({ id: existing.id, fields: { 'Per Person Amount': amount } });
        } else {
          // If association doesn't exist (e.g., new ingredient added and amount edited before save), create the link with amount
          createRecords.push({ fields: { Meals: [mealId], Ingredients: [ingredientId], 'Per Person Amount': amount } });
        }
      }

      // Perform creates first (if any)
      if (createRecords.length > 0) {
        const createUrl = `https://api.airtable.com/v0/${baseId}/Meal%20Ingredients`;
        const createResponse = await fetch(createUrl, {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ records: createRecords })
        });
        if (!createResponse.ok) {
          const err = await createResponse.json();
          throw new Error(`Failed to create Meal Ingredients for PPA: ${err.error?.message || 'Unknown error'}`);
        }
        const createdData = await createResponse.json();
        results.push({ message: `Created ${createdData.records.length} meal ingredient amount record(s)` });
      }

      // Then perform patches (Airtable supports up to 10 per request typically; here we can send all and let Airtable batch, or chunk)
      if (patchRecords.length > 0) {
        // Chunk into batches of 10 to be safe
        const chunkSize = 10;
        for (let i = 0; i < patchRecords.length; i += chunkSize) {
          const slice = patchRecords.slice(i, i + chunkSize);
          const patchUrl = `https://api.airtable.com/v0/${baseId}/Meal%20Ingredients`;
          const patchResponse = await fetch(patchUrl, {
            method: 'PATCH',
            headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ records: slice })
          });
          if (!patchResponse.ok) {
            const err = await patchResponse.json();
            throw new Error(`Failed to update Meal Ingredients PPA: ${err.error?.message || 'Unknown error'}`);
          }
          const patchedData = await patchResponse.json();
          results.push({ message: `Updated ${patchedData.records.length} meal ingredient amount record(s)` });
        }
      }
    }

    // Handle timeslot additions (update Meals table directly)
    if (timeslotAdditions && timeslotAdditions.length > 0) {
      console.log('Processing timeslot additions:', timeslotAdditions);
      for (const addition of timeslotAdditions) {
        const { mealId, timeslots } = addition;
        console.log(`Processing meal ${mealId} with timeslots:`, timeslots);
        
        // Get current timeslots for the meal
        const getMealUrl = `https://api.airtable.com/v0/${baseId}/Meals/${mealId}`;
        const getMealResponse = await fetch(getMealUrl, {
          headers: { 'Authorization': `Bearer ${apiKey}` }
        });
        
        if (getMealResponse.ok) {
          const mealData = await getMealResponse.json();
          const currentTimeslots = mealData.fields.Timeslot || [];
          const newTimeslotIds = timeslots.map(t => t.id);
          
          // Combine current and new timeslots (avoiding duplicates)
          const combinedTimeslots = [...new Set([...currentTimeslots, ...newTimeslotIds])];
          
          // Update the meal with combined timeslots
          const updateMealUrl = `https://api.airtable.com/v0/${baseId}/Meals/${mealId}`;
          const updateResponse = await fetch(updateMealUrl, {
            method: 'PATCH',
            headers: {
              'Authorization': `Bearer ${apiKey}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              fields: {
                Timeslot: combinedTimeslots
              }
            })
          });
          
          if (updateResponse.ok) {
            const updatedData = await updateResponse.json();
            console.log('Successfully updated meal timeslots:', updatedData);
            results.push({
              mealId,
              addedTimeslots: newTimeslotIds.length,
              message: `Added ${newTimeslotIds.length} timeslot(s) to meal ${mealId}`,
              timeslotNames: timeslots.map(t => t.name)
            });
          } else {
            const errorData = await updateResponse.json();
            console.error(`Failed to update meal ${mealId} with timeslots:`, errorData);
            results.push({
              mealId,
              error: `Failed to add timeslots to meal ${mealId}: ${errorData.error?.message || 'Unknown error'}`
            });
          }
        } else {
          const errorData = await getMealResponse.json();
          console.error(`Failed to get meal ${mealId}:`, errorData);
          results.push({
            mealId,
            error: `Failed to get meal ${mealId}: ${errorData.error?.message || 'Unknown error'}`
          });
        }
      }
    }

    // Handle timeslot removals (update Meals table directly)
    if (timeslotRemovals && timeslotRemovals.length > 0) {
      console.log('Processing timeslot removals:', timeslotRemovals);
      for (const removal of timeslotRemovals) {
        const { mealId, timeslotIds } = removal;
        console.log(`Removing timeslots ${timeslotIds} from meal ${mealId}`);
        
        // Get current timeslots for the meal
        const getMealUrl = `https://api.airtable.com/v0/${baseId}/Meals/${mealId}`;
        const getMealResponse = await fetch(getMealUrl, {
          headers: { 'Authorization': `Bearer ${apiKey}` }
        });
        
        if (getMealResponse.ok) {
          const mealData = await getMealResponse.json();
          const currentTimeslots = mealData.fields.Timeslot || [];
          
          // Remove specified timeslots
          const remainingTimeslots = currentTimeslots.filter(id => !timeslotIds.includes(id));
          
          // Update the meal with remaining timeslots
          const updateMealUrl = `https://api.airtable.com/v0/${baseId}/Meals/${mealId}`;
          const updateResponse = await fetch(updateMealUrl, {
            method: 'PATCH',
            headers: {
              'Authorization': `Bearer ${apiKey}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              fields: {
                Timeslot: remainingTimeslots
              }
            })
          });
          
          if (updateResponse.ok) {
            const updatedData = await updateResponse.json();
            console.log('Successfully removed meal timeslots:', updatedData);
            results.push({
              mealId,
              removedTimeslots: timeslotIds.length,
              message: `Removed ${timeslotIds.length} timeslot(s) from meal ${mealId}`
            });
          } else {
            const errorData = await updateResponse.json();
            console.error(`Failed to update meal ${mealId} timeslots:`, errorData);
            results.push({
              mealId,
              error: `Failed to remove timeslots from meal ${mealId}: ${errorData.error?.message || 'Unknown error'}`
            });
          }
        } else {
          const errorData = await getMealResponse.json();
          console.error(`Failed to get meal ${mealId}:`, errorData);
          results.push({
            mealId,
            error: `Failed to get meal ${mealId}: ${errorData.error?.message || 'Unknown error'}`
          });
        }
      }
    }

    // Handle cook additions (update Meals table directly)
    if (cookAdditions && cookAdditions.length > 0) {
      console.log('Processing cook additions:', cookAdditions);
      for (const addition of cookAdditions) {
        const { mealId, cooks } = addition;
        console.log(`Processing meal ${mealId} with cooks:`, cooks);
        
        // Get current cooks for the meal
        const getMealUrl = `https://api.airtable.com/v0/${baseId}/Meals/${mealId}`;
        const getMealResponse = await fetch(getMealUrl, {
          headers: { 'Authorization': `Bearer ${apiKey}` }
        });
        
        if (getMealResponse.ok) {
          const mealData = await getMealResponse.json();
          const currentCooks = mealData.fields.Cook || [];
          const newCookIds = cooks.map(c => c.id);
          
          // Combine current and new cooks (avoiding duplicates)
          const combinedCooks = [...new Set([...currentCooks, ...newCookIds])];
          
          // Update the meal with combined cooks
          const updateMealUrl = `https://api.airtable.com/v0/${baseId}/Meals/${mealId}`;
          const updateResponse = await fetch(updateMealUrl, {
            method: 'PATCH',
            headers: {
              'Authorization': `Bearer ${apiKey}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              fields: {
                Cook: combinedCooks
              }
            })
          });
          
          if (updateResponse.ok) {
            const updatedData = await updateResponse.json();
            console.log('Successfully updated meal cooks:', updatedData);
            results.push({
              mealId,
              addedCooks: newCookIds.length,
              message: `Added ${newCookIds.length} cook(s) to meal ${mealId}`,
              cookNames: cooks.map(c => c.name)
            });
          } else {
            const errorData = await updateResponse.json();
            console.error(`Failed to update meal ${mealId} with cooks:`, errorData);
            results.push({
              mealId,
              error: `Failed to add cooks to meal ${mealId}: ${errorData.error?.message || 'Unknown error'}`
            });
          }
        } else {
          const errorData = await getMealResponse.json();
          console.error(`Failed to get meal ${mealId}:`, errorData);
          results.push({
            mealId,
            error: `Failed to get meal ${mealId}: ${errorData.error?.message || 'Unknown error'}`
          });
        }
      }
    }

    // Handle cook removals (update Meals table directly)
    if (cookRemovals && cookRemovals.length > 0) {
      console.log('Processing cook removals:', cookRemovals);
      for (const removal of cookRemovals) {
        const { mealId, cookIds } = removal;
        console.log(`Removing cooks ${cookIds} from meal ${mealId}`);
        
        // Get current cooks for the meal
        const getMealUrl = `https://api.airtable.com/v0/${baseId}/Meals/${mealId}`;
        const getMealResponse = await fetch(getMealUrl, {
          headers: { 'Authorization': `Bearer ${apiKey}` }
        });
        
        if (getMealResponse.ok) {
          const mealData = await getMealResponse.json();
          const currentCooks = mealData.fields.Cook || [];
          
          // Remove specified cooks
          const remainingCooks = currentCooks.filter(id => !cookIds.includes(id));
          
          // Update the meal with remaining cooks
          const updateMealUrl = `https://api.airtable.com/v0/${baseId}/Meals/${mealId}`;
          const updateResponse = await fetch(updateMealUrl, {
            method: 'PATCH',
            headers: {
              'Authorization': `Bearer ${apiKey}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              fields: {
                Cook: remainingCooks
              }
            })
          });
          
          if (updateResponse.ok) {
            const updatedData = await updateResponse.json();
            console.log('Successfully removed meal cooks:', updatedData);
            results.push({
              mealId,
              removedCooks: cookIds.length,
              message: `Removed ${cookIds.length} cook(s) from meal ${mealId}`
            });
          } else {
            const errorData = await updateResponse.json();
            console.error(`Failed to update meal ${mealId} cooks:`, errorData);
            results.push({
              mealId,
              error: `Failed to remove cooks from meal ${mealId}: ${errorData.error?.message || 'Unknown error'}`
            });
          }
        } else {
          const errorData = await getMealResponse.json();
          console.error(`Failed to get meal ${mealId}:`, errorData);
          results.push({
            mealId,
            error: `Failed to get meal ${mealId}: ${errorData.error?.message || 'Unknown error'}`
          });
        }
      }
    }

  return R.ok({ message: 'Operations completed successfully', results });

  } catch (error) {
  console.error('Error updating meals:', error);
  const detail = (error && (error.message || error.toString())) || 'Unknown error';
  return R.serverError('Failed to update meals', detail);
  }
};
