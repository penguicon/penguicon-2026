/**
 * Shared record helper utilities
 */
(function(global){
  function getPhotoUrlFromRecord(rec){
    if (!rec || !rec.fields) return '';
    const raw = rec.fields['Photo'];
    if (typeof raw === 'string') return raw;
    if (Array.isArray(raw) && raw.length > 0) return raw[0]?.thumbnails?.large?.url || raw[0]?.url || '';
    return '';
  }

  const helpers = { getPhotoUrlFromRecord };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = helpers;
  } else {
    global.RecordHelpers = helpers;
  }
})(typeof window !== 'undefined' ? window : globalThis);

