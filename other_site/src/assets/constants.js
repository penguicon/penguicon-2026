// Shared constants for menu planning UI
// Provides globally accessible arrays for units and categories to avoid duplication.
// @typedef {Object} Ingredient
// @property {string} id
// @property {string} name
// @property {string} unit
// @property {string} category
//
// @typedef {Object} Meal
// @property {string} id
// @property {string} name
// @property {string[]} timeslotIds
// @property {string[]} cookIds
//
// @typedef {Object} GroceryItem
// @property {string} name
// @property {string} unit
// @property {string} category
// @property {number} quantity
(function(global){
  const Units = [
    'grams (g)','kilograms (kg)','ounces (oz)','pounds (lb)','milliliters (ml)',
    'liters (L)','cups','tablespoons (tbsp)','teaspoons (tsp)','each (whole item)'
  ];
  const Categories = [
    'Produce','Protein','Dairy And Refrigerated','Frozen','Bulk Staples Like Pasta Rice Or Peas',
    'Canned And Jarred','Flour And Milled Grains','Bakery','Seasonings And Sweeteners','Oils And Vinegars',
    'Snacks Nuts And Dried Fruit','Condiments And Sauces','Beverages'
  ];
  global.MenuPlanConstants = { Units, Categories };
})(window);
