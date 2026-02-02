// Data transformation & normalization utilities
(function(global){
  const DataTransforms = {
    normalizeMeal(meal){
      if(!meal || !meal.fields) return meal;
      return {
        id: meal.id,
        name: meal.fields.Name || '',
        timeslotIds: Array.isArray(meal.fields.Timeslot) ? meal.fields.Timeslot : (meal.fields.Timeslot ? [meal.fields.Timeslot] : []),
        cookIds: Array.isArray(meal.fields.Cook) ? meal.fields.Cook : (meal.fields.Cook ? [meal.fields.Cook] : []),
      };
    },
    normalizeIngredient(ingredient){
      if(!ingredient || !ingredient.fields) return ingredient;
      return {
        id: ingredient.id,
        name: ingredient.fields.Name || 'Unknown',
        unit: ingredient.fields.Unit || 'unit',
        category: ingredient.fields.Category || 'Other'
      };
    },
    generateGroceryList(data){
      if(!data || !data.mealIngredients || !data.ingredients) return [];
      const groceryMap = new Map();
      data.mealIngredients.forEach(mealIngredient => {
        const ingredientIds = mealIngredient.fields.Ingredients || [];
        ingredientIds.forEach(ingredientId => {
          const ingredient = data.ingredients.find(ing => ing.id === ingredientId);
          if (ingredient && ingredient.fields) {
            const name = ingredient.fields.Name || 'Unknown';
            const unit = ingredient.fields.Unit || 'unit';
            const category = ingredient.fields.Category || 'Other';
            const key = `${name}|${unit}|${category}`;
            if (!groceryMap.has(key)) {
              groceryMap.set(key, { name, unit, category, quantity: 0 });
            }
            // Placeholder: quantity accumulation strategy can be refined later
            groceryMap.get(key).quantity += 1;
          }
        });
      });
      return Array.from(groceryMap.values()).sort((a,b)=> a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
    }
  };
  global.DataTransforms = DataTransforms;
})(window);
