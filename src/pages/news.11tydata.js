module.exports = {
  filtersPane: "components/filters-pane.njk",
  filtersTitle: "Filters",
  filtersExpandedToggle: true,
  filtersExpandedLabel: "Expanded",
  filtersTagsLabel: "Tags",
  eleventyComputed: {
    filtersTags: (data) => {
      const set = new Set();
      (data.collections?.news || []).forEach((post) => {
        const tags = Array.isArray(post?.data?.tags)
          ? post.data.tags
          : post?.data?.tags
            ? [post.data.tags]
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

