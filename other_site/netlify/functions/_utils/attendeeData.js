const fetch = require('node-fetch');
const { hydrateAttendeeNames } = require('./attendeeNames');

const DEFAULT_ATTENDEE_TABLE = process.env.AIRTABLE_TABLE_NAME || 'Attendees';
const DEFAULT_EVENTS_TABLE = process.env.AIRTABLE_EVENTS_TABLE_NAME || 'Events';
const PERSON_FIELD_ALLOWLIST = ['Name', 'Email', 'Notes', 'Applications', 'Photo', 'Display Name'];

async function fetchAttendanceByAccessKey({ baseId, apiKey, tableName = DEFAULT_ATTENDEE_TABLE, accessKey }) {
  const encodedTable = encodeURIComponent(tableName);
  const sanitizedKey = String(accessKey).replace(/'/g, "\\'");
  const filter = encodeURIComponent(`{Access key}='${sanitizedKey}'`);
  const url = `https://api.airtable.com/v0/${baseId}/${encodedTable}?filterByFormula=${filter}`;

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${apiKey}` }
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Failed to fetch attendee by access key: ${response.status} ${response.statusText} ${errText}`);
  }

  const data = await response.json();
  return (data.records || [])[0] || null;
}

async function fetchEventById({ baseId, apiKey, tableName = DEFAULT_EVENTS_TABLE, eventId }) {
  if (!eventId) return null;
  const encodedTable = encodeURIComponent(tableName);
  const url = `https://api.airtable.com/v0/${baseId}/${encodedTable}/${eventId}`;
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${apiKey}` }
  });

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Failed to fetch event record: ${response.status} ${response.statusText} ${errText}`);
  }

  const record = await response.json();
  if (!record || !record.id) return null;
  return { id: record.id, fields: record.fields || {}, createdTime: record.createdTime };
}

function extractPersonFromAttendance(attendanceRecord) {
  if (!attendanceRecord || !attendanceRecord.fields) return null;
  const linkedIds = attendanceRecord.fields['Name__linkedIds'];
  const personId = Array.isArray(linkedIds) ? linkedIds[0] : null;
  if (!personId) return null;

  const fields = {};
  for (const name of PERSON_FIELD_ALLOWLIST) {
    if (Object.prototype.hasOwnProperty.call(attendanceRecord.fields, name)) {
      fields[name] = attendanceRecord.fields[name];
    }
  }

  return { id: personId, fields };
}

async function getAttendeeBundleByAccessKey({
  accessKey,
  baseId = process.env.AIRTABLE_BASE_ID,
  apiKey = process.env.AIRTABLE_ACCESS_TOKEN,
  attendeeTableName = DEFAULT_ATTENDEE_TABLE,
  eventsTableName = DEFAULT_EVENTS_TABLE
}) {
  if (!accessKey) {
    throw new Error('accessKey is required');
  }
  if (!apiKey || !baseId) {
    throw new Error('Missing Airtable credentials');
  }

  const attendanceRecord = await fetchAttendanceByAccessKey({
    accessKey,
    baseId,
    apiKey,
    tableName: attendeeTableName
  });

  if (!attendanceRecord) return null;

  const [hydrated] = await hydrateAttendeeNames([attendanceRecord], {
    baseId,
    apiKey,
    attendeeTableName
  });

  const person = extractPersonFromAttendance(hydrated);
  const eventField = hydrated?.fields?.Event;
  const eventId = Array.isArray(eventField) ? eventField[0] : null;
  const event = eventId ? await fetchEventById({
    baseId,
    apiKey,
    tableName: eventsTableName,
    eventId
  }) : null;

  return {
    attendance: hydrated,
    person,
    event
  };
}

module.exports = {
  getAttendeeBundleByAccessKey
};
