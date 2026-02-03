module.exports = {
  filtersPane: "components/filters-pane.njk",
  filtersTitle: "Filters",
  filtersExpandedToggle: true,
  filtersExpandedLabel: "Expanded",
  filtersTagsLabel: "Tags",
  eleventyComputed: {
    filtersTags: (data) => {
      const set = new Set();
      (data.schedule || []).forEach((item) => {
        const tags = Array.isArray(item?.tags)
          ? item.tags
          : item?.tags
            ? [item.tags]
            : [];
        tags.forEach((tag) => {
          if (tag != null) set.add(String(tag));
        });
      });
      return Array.from(set)
        .filter((tag) => tag.length > 0)
        .sort((a, b) => a.localeCompare(b));
    },
  },
};
