const fetch = require("node-fetch");
const R = require("./_utils/response");
const { hydrateAttendeeNames } = require("./_utils/attendeeNames");
const { resolveEventFilterFromParams } = require("./_utils/eventFilter");

exports.handler = async (event) => {
  const apiKey = process.env.AIRTABLE_ACCESS_TOKEN;
  const baseId = process.env.AIRTABLE_BASE_ID;
  const tableName = process.env.AIRTABLE_TABLE_NAME;
  const encodedTable = encodeURIComponent(tableName);

  let allRecords = [];
  let offset = null;

  const fieldParams = ['Name', 'Access key']
    .map(field => `fields[]=${encodeURIComponent(field)}`)
    .join('&');

  const eventFilter = resolveEventFilterFromParams(event?.queryStringParameters);

  try {
    do {
      // Build URL with pagination support
      const urlBase = `https://api.airtable.com/v0/${baseId}/${encodedTable}`;
      const queryParts = [];
      if (eventFilter) {
        queryParts.push(`filterByFormula=${encodeURIComponent(eventFilter)}`);
      }
      queryParts.push(fieldParams);
      let url = `${urlBase}?${queryParts.join('&')}`;
      if (offset) {
        url += `&offset=${offset}`;
      }

      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${apiKey}` }
      });
      
      if (!response.ok) {
        throw new Error(`Airtable API error: ${response.status} ${response.statusText}`);
      }
      
      const data = await response.json();
      allRecords = allRecords.concat(data.records);
      offset = data.offset;
    } while (offset);

    const hydratedRecords = await hydrateAttendeeNames(allRecords, {
      baseId,
      apiKey,
      attendeeTableName: tableName,
      fallbackText: 'Unnamed Attendee'
    });
    // Sort records by Name field for better presentation
    hydratedRecords.sort((a, b) => {
      const nameA = (a.fields.Name || '').toLowerCase();
      const nameB = (b.fields.Name || '').toLowerCase();
      return nameA.localeCompare(nameB);
    });

    return R.ok({ records: hydratedRecords, count: hydratedRecords.length });
  } catch (error) {
    console.error('Error fetching attendees:', error);
    return R.serverError('Server error', error?.message);
  }
};
