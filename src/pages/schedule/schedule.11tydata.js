module.exports = {
  filtersPane: "components/filters-pane.njk",
  filtersTitle: "Filters",
  filtersExpandedToggle: true,
  filtersExpandedLabel: "Expanded",
  filtersTagsLabel: "Tags",
  filtersParticipantsLabel: "Participants",
  eleventyComputed: {
    filtersTags: (data) => data.collections?.scheduleTags || [],
    filtersParticipants: (data) => data.collections?.scheduleParticipants || [],
  },
};
