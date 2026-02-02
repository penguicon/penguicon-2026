(function(global){
  function mealCard(meal){
    // Expect normalized meal object
    return `<div class="form-record-item" data-meal-id="${meal.id}">
      <div class="form-record-title">Meal</div>
      <div class="form-field-group">
        <label class="form-field-label">Name</label>
        <input class="form-input meal-name-input" data-meal-id="${meal.id}" data-field="Name" name="meal-name-${meal.id}" value="${meal.name||''}" />
      </div>
    </div>`;
  }
  global.mealCard = mealCard;
})(window);
