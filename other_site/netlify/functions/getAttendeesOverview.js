const fetch = require('node-fetch');
const R = require('./_utils/response');
const { hydrateAttendeeNames } = require('./_utils/attendeeNames');
const { resolveEventFilterFromParams } = require('./_utils/eventFilter');

// Returns Name & Payments for all Attendees plus aggregate sum
// Adds diagnostic logging to help identify field naming / config issues.
exports.handler = async (event) => {
  const apiKey = process.env.AIRTABLE_ACCESS_TOKEN;
  const baseId = process.env.AIRTABLE_BASE_ID;
  const tableName = process.env.AIRTABLE_TABLE_NAME || 'Attendees';

  if (!apiKey || !baseId || !tableName) {
    return R.serverError('Missing Airtable environment configuration');
  }

  let allRecords = [];
  let offset = null;
  let totalPayments = 0;

  const eventFilter = resolveEventFilterFromParams(event?.queryStringParameters);

  try {
    console.log('[getAttendeesOverview] starting', { tableName });
    do {
      const queryParts = [
        'fields[]=Name',
        'fields[]=Payment',
        'fields[]=Registration%20Status'
      ];
      if (eventFilter) {
        queryParts.unshift(`filterByFormula=${encodeURIComponent(eventFilter)}`);
      }
      let url = `https://api.airtable.com/v0/${baseId}/${encodeURIComponent(tableName)}?${queryParts.join('&')}`;
      if (offset) url += `&offset=${offset}`;
      const response = await fetch(url, { headers: { Authorization: `Bearer ${apiKey}` } });
      if (!response.ok) {
        let errText = '';
        try { errText = await response.text(); } catch(_) {}
        throw new Error(`Airtable API error ${response.status} ${response.statusText} ${errText}`);
      }
      const data = await response.json();
      for (const rec of data.records || []) {
        const val = rec.fields?.Payment;
        const num = typeof val === 'number' ? val : parseFloat(val);
        if (!isNaN(num)) totalPayments += num;
      }
      allRecords = allRecords.concat(data.records || []);
      offset = data.offset;
    } while (offset);

    const hydratedRecords = await hydrateAttendeeNames(allRecords, {
      baseId,
      apiKey,
      attendeeTableName: tableName,
      fallbackText: 'Unnamed Attendee'
    });
    hydratedRecords.sort((a,b)=> (a.fields?.Name||'').localeCompare(b.fields?.Name||''));
    console.log('[getAttendeesOverview] success', { count: hydratedRecords.length, totalPayments });
    return R.ok({ records: hydratedRecords, count: hydratedRecords.length, totalPayments, tableUsed: tableName, paymentFieldUsed: 'Payment' });
  } catch (error) {
    console.error('Error fetching attendees overview', error);
    return R.serverError('Server error', error?.message);
  }
};
