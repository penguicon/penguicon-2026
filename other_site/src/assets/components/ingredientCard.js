(function(global){
  function ingredientCard(ing){
    return `<div class="form-record-item" data-ingredient-id="${ing.id}">
      <div class="form-record-title">Ingredient</div>
      <div class="ingredient-fields">
        <input class="form-input ingredient-name-input" data-ingredient-id="${ing.id}" data-field="Name" name="ingredient-name-${ing.id}" value="${ing.name||''}" />
        <select class="form-select ingredient-unit-select" data-ingredient-id="${ing.id}" data-field="Unit" name="ingredient-unit-${ing.id}">
          <option value="${ing.unit}">${ing.unit}</option>
        </select>
      </div>
    </div>`;
  }
  global.ingredientCard = ingredientCard;
})(window);
