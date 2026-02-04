module.exports = {
  filtersPane: "components/filters-pane.njk",
  filtersTitle: "Filters",
  filtersExpandedToggle: true,
  filtersExpandedLabel: "Expanded",
  filtersTagsLabel: "Tags",
  filtersAuthorsLabel: "Authors",
  eleventyComputed: {
    filtersTags: (data) => data.collections?.newsTags || [],
    filtersAuthors: (data) => data.collections?.newsAuthors || [],
  },
};
