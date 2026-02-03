module.exports = {
  filtersPane: "components/filters-pane.njk",
  filtersTitle: "Filters",
  filtersExpandedToggle: true,
  filtersExpandedLabel: "Expanded",
  filtersTagsLabel: "Tags",
  filtersAuthorsLabel: "Authors",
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
    filtersAuthors: (data) => {
      const set = new Set();
      (data.collections?.news || []).forEach((post) => {
        const authors = Array.isArray(post?.data?.authors)
          ? post.data.authors
          : post?.data?.authors
            ? [post.data.authors]
            : post?.data?.author
              ? [post.data.author]
              : [];
        authors.forEach((author) => {
          if (author != null) set.add(String(author));
        });
      });
      return Array.from(set)
        .filter((author) => author.length > 0)
        .sort((a, b) => a.localeCompare(b));
    },
  },
};
