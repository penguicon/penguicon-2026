const fetch = require('node-fetch');

const STAFF_ACCESS_REGEX = /^\S{1,20}$/;

function normalizeStaffAccessCode(raw) {
  return String(raw || '').trim();
}

function isValidStaffAccessCode(code) {
  return STAFF_ACCESS_REGEX.test(code);
}

async function hasStaffAccessCode({ code, baseId, apiKey, eventsTableName }) {
  const normalized = normalizeStaffAccessCode(code);
  if (!isValidStaffAccessCode(normalized)) {
    return false;
  }
  if (!apiKey || !baseId) {
    throw new Error('Missing Airtable credentials');
  }

  const table = encodeURIComponent(eventsTableName || process.env.AIRTABLE_EVENTS_TABLE_NAME || 'Events');
  const safeCode = normalized.replace(/'/g, "\\'");
  const filter = `SEARCH('${safeCode}', {Password})`;
  const url = `https://api.airtable.com/v0/${baseId}/${table}?maxRecords=1&filterByFormula=${encodeURIComponent(filter)}`;

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${apiKey}` }
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Airtable API error: ${response.status} ${response.statusText} ${errText}`);
  }

  const data = await response.json();
  return Array.isArray(data.records) && data.records.length > 0;
}

module.exports = {
  normalizeStaffAccessCode,
  isValidStaffAccessCode,
  hasStaffAccessCode
};
