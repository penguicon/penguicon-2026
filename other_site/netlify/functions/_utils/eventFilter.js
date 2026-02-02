function buildEventFilterCondition({ eventId, eventName }) {
  const sanitizedId = (eventId || '').trim();
  if (sanitizedId) {
    const safeId = sanitizedId.replace(/'/g, "\\'");
    return `SEARCH('${safeId}',ARRAYJOIN({Event}))>0`;
  }
  const sanitizedName = (eventName || '').trim();
  if (sanitizedName) {
    const safeName = sanitizedName.replace(/'/g, "\\'");
    return `SEARCH('${safeName}',ARRAYJOIN({Event}))>0`;
  }
  return null;
}

function resolveEventFilterFromParams(params = {}) {
  const eventId = params?.eventId;
  const eventName = params?.eventName;
  return buildEventFilterCondition({ eventId, eventName });
}

module.exports = {
  buildEventFilterCondition,
  resolveEventFilterFromParams
};
