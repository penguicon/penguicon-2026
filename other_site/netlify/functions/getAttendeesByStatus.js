const fetch = require("node-fetch");
const R = require("./_utils/response");
const { hydrateAttendeeNames } = require("./_utils/attendeeNames");
const { resolveEventFilterFromParams } = require("./_utils/eventFilter");

exports.handler = async (event) => {
  const apiKey = process.env.AIRTABLE_ACCESS_TOKEN;
  const baseId = process.env.AIRTABLE_BASE_ID;
  const tableName = process.env.AIRTABLE_TABLE_NAME;
  const encodedTable = encodeURIComponent(tableName);
  const fieldParams = ['Name', 'Access key']
    .map(field => `fields[]=${encodeURIComponent(field)}`)
    .join('&');

  const { status } = event.queryStringParameters || {};
  if (!status) {
    return R.badRequest('Missing status');
  }

  let allRecords = [];
  let offset = null;

  const eventFilter = resolveEventFilterFromParams(event?.queryStringParameters);

  try {
    const sanitizedStatus = String(status).replace(/'/g, "\\'");
    const conditions = [`{Registration Status}='${sanitizedStatus}'`];
    if (eventFilter) conditions.push(eventFilter);
    const formulaString = conditions.length > 1 ? `AND(${conditions.join(',')})` : conditions[0];
    const formula = encodeURIComponent(formulaString);

    do {
      // Only return the fields we need downstream
      let url = `https://api.airtable.com/v0/${baseId}/${encodedTable}?filterByFormula=${formula}&${fieldParams}`;
      if (offset) {
        url += `&offset=${offset}`;
      }

      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${apiKey}` }
      });

      if (!response.ok) {
        const msg = `${response.status} ${response.statusText}`;
        throw new Error(`Airtable API error: ${msg}`);
      }

      const data = await response.json();
      allRecords = allRecords.concat(data.records || []);
      offset = data.offset;
    } while (offset);

    const hydratedRecords = await hydrateAttendeeNames(allRecords, {
      baseId,
      apiKey,
      attendeeTableName: tableName,
      fallbackText: 'Unnamed Attendee'
    });
    // Sort records by Name for presentation
    hydratedRecords.sort((a, b) => {
      const nameA = (a.fields.Name || '').toLowerCase();
      const nameB = (b.fields.Name || '').toLowerCase();
      return nameA.localeCompare(nameB);
    });

    return R.ok({ records: hydratedRecords, count: hydratedRecords.length });
  } catch (error) {
    console.error('Error fetching attendees by status:', error);
    return R.serverError('Server error', error?.message);
  }
};
