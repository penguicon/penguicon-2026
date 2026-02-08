module.exports = {
  filtersPane: "components/filters-pane.njk",
  filtersTitle: "Filters",
  filtersTagsLabel: "Tags",
  eleventyComputed: {
    filtersTags: (data) => data.collections?.suggestedSessionTags || [],
  },
};
