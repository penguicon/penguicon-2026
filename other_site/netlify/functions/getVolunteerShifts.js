const fetch = require("node-fetch");
const R = require("./_utils/response");
const { hydrateAttendeeNames } = require("./_utils/attendeeNames");

// Fetch all records from a given table (by name) with optional fields selection
async function fetchAllRecords({ baseId, apiKey, tableName, fields = [] }) {
  const encodedTable = encodeURIComponent(tableName);
  const headers = { Authorization: `Bearer ${apiKey}` };
  const fieldParams = fields.map(f => `fields[]=${encodeURIComponent(f)}`).join('&');

  let url = `https://api.airtable.com/v0/${baseId}/${encodedTable}` + (fieldParams ? `?${fieldParams}` : '');
  const all = [];
  let safety = 0;

  while (url && safety < 200) {
    const resp = await fetch(url, { headers });
    const json = await resp.json();
    if (!resp.ok) {
      const msg = json && json.error ? json.error : resp.statusText;
      throw new Error(`Airtable fetch failed for ${tableName}: ${msg}`);
    }
    if (Array.isArray(json.records)) all.push(...json.records);
    if (json.offset) {
      const base = `https://api.airtable.com/v0/${baseId}/${encodedTable}`;
      const sep = url.includes('?') ? '&' : '?';
      url = `${base}${sep}${fieldParams ? `${fieldParams}&` : ''}offset=${json.offset}`;
    } else {
      url = null;
    }
    safety++;
  }

  return all;
}

// Batch fetch records by IDs from any table, returning specified minimal fields
async function fetchRecordsByIds({ baseId, apiKey, tableName, ids = [], fields = [] }) {
  const headers = { Authorization: `Bearer ${apiKey}` };
  const encodedTable = encodeURIComponent(tableName);
  const chunks = [];
  const size = 50; // conservative to avoid long filterByFormula
  for (let i = 0; i < ids.length; i += size) chunks.push(ids.slice(i, i + size));

  const fieldParams = fields.map(f => `fields[]=${encodeURIComponent(f)}`).join('&');
  const results = [];
  for (const chunk of chunks) {
    if (chunk.length === 0) continue;
    const filterFormula = `OR(${chunk.map(id => `RECORD_ID()='${id}'`).join(',')})`;
    const url = `https://api.airtable.com/v0/${baseId}/${encodedTable}?filterByFormula=${encodeURIComponent(filterFormula)}${fieldParams ? `&${fieldParams}` : ''}`;
    const resp = await fetch(url, { headers });
    const json = await resp.json();
    if (!resp.ok) {
      const msg = json && json.error ? json.error : resp.statusText;
      throw new Error(`Airtable fetch failed for ${tableName}: ${msg}`);
    }
    results.push(...(json.records || []));
  }
  return results;
}

// Batch fetch attendees by record IDs, returning minimal fields
async function fetchAttendeesByIds({ baseId, apiKey, tableName, ids = [] }) {
  const headers = { Authorization: `Bearer ${apiKey}` };
  const encodedTable = encodeURIComponent(tableName);
  const chunks = [];
  const size = 50; // conservative to avoid long filterByFormula
  for (let i = 0; i < ids.length; i += size) chunks.push(ids.slice(i, i + size));

  const results = [];
  for (const chunk of chunks) {
    if (chunk.length === 0) continue;
    const filterFormula = `OR(${chunk.map(id => `RECORD_ID()='${id}'`).join(',')})`;
    const url = `https://api.airtable.com/v0/${baseId}/${encodedTable}?filterByFormula=${encodeURIComponent(filterFormula)}&fields[]=${encodeURIComponent('Name')}`;
    const resp = await fetch(url, { headers });
    const json = await resp.json();
    if (!resp.ok) {
      const msg = json && json.error ? json.error : resp.statusText;
      throw new Error(`Airtable attendee fetch failed: ${msg}`);
    }
    results.push(...(json.records || []));
  }
  return hydrateAttendeeNames(results, {
    baseId,
    apiKey,
    attendeeTableName: tableName,
    fallbackText: 'Unnamed'
  });
}

exports.handler = async () => {
  const AIRTABLE_API_KEY = process.env.AIRTABLE_ACCESS_TOKEN;
  const AIRTABLE_BASE_ID = process.env.AIRTABLE_BASE_ID;
  const ATTENDEE_TABLE = process.env.AIRTABLE_TABLE_NAME; // Reuse configured attendees table

  if (!AIRTABLE_API_KEY || !AIRTABLE_BASE_ID || !ATTENDEE_TABLE) {
    return R.serverError('Airtable configuration missing. Please check environment variables.');
  }

  try {
    // Fetch all volunteer shifts with only required fields
    const shifts = await fetchAllRecords({
      baseId: AIRTABLE_BASE_ID,
      apiKey: AIRTABLE_API_KEY,
      tableName: 'Volunteer shifts',
      // Fetch all fields to be robust across label variants
      fields: []
    });

    // Collect unique attendee IDs referenced by shifts
    const uniqueAssigneeIds = Array.from(new Set(
      shifts.flatMap(r => Array.isArray(r.fields?.Assignee) ? r.fields.Assignee : [])
    ));

    // Collect unique timeslot IDs referenced by shifts (take all to be safe; we'll use the first for sort)
    const uniqueTimeslotIds = Array.from(new Set(
      shifts.flatMap(r => {
        const arr = r?.fields?.timeslot || r?.fields?.Timeslot || [];
        return Array.isArray(arr) ? arr : [];
      })
    ));

    // Fetch attendee names for referenced IDs
    const attendeeRecords = await fetchAttendeesByIds({
      baseId: AIRTABLE_BASE_ID,
      apiKey: AIRTABLE_API_KEY,
      tableName: ATTENDEE_TABLE,
      ids: uniqueAssigneeIds
    });

    // Fetch timeslot details (Day, Start time standard) for referenced IDs
    let timeslotRecords = [];
    try {
      timeslotRecords = await fetchRecordsByIds({
        baseId: AIRTABLE_BASE_ID,
        apiKey: AIRTABLE_API_KEY,
        tableName: 'Timeslots',
        fields: ['Day', 'Start time standard'],
        ids: uniqueTimeslotIds
      });
    } catch (e) {
      // Fallback: fetch all timeslots, then filter locally
      const allTs = await fetchAllRecords({
        baseId: AIRTABLE_BASE_ID,
        apiKey: AIRTABLE_API_KEY,
        tableName: 'Timeslots',
        fields: ['Day', 'Start time standard']
      });
      const idSet = new Set(uniqueTimeslotIds);
      timeslotRecords = allTs.filter(r => idSet.has(r.id));
    }

    // Build a map id -> name for easy client rendering
    const attendeesById = attendeeRecords.reduce((acc, rec) => {
      acc[rec.id] = rec.fields?.Name || 'Unnamed';
      return acc;
    }, {});

    // Build map of timeslotId -> { day, start }
    const timeslotsById = timeslotRecords.reduce((acc, rec) => {
      acc[rec.id] = {
        day: rec.fields?.['Day'] || '',
        start: rec.fields?.['Start time standard'] || ''
      };
      return acc;
    }, {});

    // Helpers for sorting
    const dayOrder = ['Thursday', 'Friday', 'Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday'];
    function getDayIndex(day) {
      const i = dayOrder.indexOf(day);
      return i === -1 ? 99 : i;
    }
    function parseStartMinutes(text) {
      if (!text || typeof text !== 'string') return 24 * 60;
      const m = text.toLowerCase().match(/\b(1[0-2]|[1-9])(?::([0-5][0-9]))?\s*([ap])m\b/);
      if (!m) return 24 * 60;
      let h = parseInt(m[1], 10);
      const min = m[2] ? parseInt(m[2], 10) : 0;
      const ap = m[3];
      if (ap === 'p' && h < 12) h += 12;
      if (ap === 'a' && h === 12) h = 0;
      return h * 60 + min;
    }

    // Sort shifts using first linked timeslot's Day and Start time
    const sortedShifts = [...shifts].sort((a, b) => {
      const aLinks = a?.fields?.timeslot || a?.fields?.Timeslot || [];
      const bLinks = b?.fields?.timeslot || b?.fields?.Timeslot || [];
      const aFirstTs = Array.isArray(aLinks) ? aLinks[0] : null;
      const bFirstTs = Array.isArray(bLinks) ? bLinks[0] : null;
      const aTs = aFirstTs ? timeslotsById[aFirstTs] : null;
      const bTs = bFirstTs ? timeslotsById[bFirstTs] : null;

      const aDayIdx = getDayIndex(aTs?.day || '');
      const bDayIdx = getDayIndex(bTs?.day || '');
      if (aDayIdx !== bDayIdx) return aDayIdx - bDayIdx;

      const aMin = parseStartMinutes(aTs?.start || '');
      const bMin = parseStartMinutes(bTs?.start || '');
      if (aMin !== bMin) return aMin - bMin;

      // Fallback tie-breaker: uid alpha
      const au = (a.fields?.uid || '').toLowerCase();
      const bu = (b.fields?.uid || '').toLowerCase();
      return au.localeCompare(bu);
    });

    return R.ok({ shifts: sortedShifts, attendeesById, timeslotsById, count: sortedShifts.length });
  } catch (error) {
    console.error('Error fetching volunteer shifts:', error);
    // Surface underlying error message for easier debugging in UI
    return R.serverError(error?.message || 'Server error');
  }
};
