/**
 * @param {unknown[]} values
 * @returns {string[]}
 */
const uniqueValues = (values) => {
  const valueByKey = new Map();
  values.forEach((value) => {
    const text = String(value || "").trim();
    if (!text) return;
    const key = text.toLowerCase();
    if (!valueByKey.has(key)) valueByKey.set(key, text);
  });
  return Array.from(valueByKey.values()).sort((first, second) => first.localeCompare(second));
};

/**
 * @param {unknown} data
 * @returns {Array<{
 *   tags?: unknown,
 *   programparticipants?: unknown
 * }>}
 */
const getLiveScheduleItems = (data) => {
  const items = data?.liveScheduleData?.items;
  return Array.isArray(items) ? items : [];
};

module.exports = {
  filtersPane: "components/filters-pane.njk",
  filtersTitle: "Filters",
  filtersExpandedToggle: true,
  filtersExpandedLabel: "Expanded",
  filtersTagsLabel: "Tags",
  filtersParticipantsLabel: "Participants",
  eleventyComputed: {
    schedule: (data) => getLiveScheduleItems(data),
    filtersTags: (data) => {
      const items = getLiveScheduleItems(data);
      return uniqueValues(items.flatMap((item) => (Array.isArray(item?.tags) ? item.tags : [])));
    },
    filtersParticipants: (data) => {
      const items = getLiveScheduleItems(data);
      return uniqueValues(items.flatMap((item) => (Array.isArray(item?.programparticipants) ? item.programparticipants : [])));
    },
  },
};
