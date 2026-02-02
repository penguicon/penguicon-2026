const fetch = require("node-fetch");
const R = require("./_utils/response");
const { resolveEventFilterFromParams } = require("./_utils/eventFilter");

// Simple cold-start cache for metadata to reduce repeated meta calls
let cached = { tableId: null, allowedFields: null };

exports.handler = async (event) => {
  const AIRTABLE_API_KEY = process.env.AIRTABLE_ACCESS_TOKEN;
  const AIRTABLE_BASE_ID = process.env.AIRTABLE_BASE_ID;

  const eventParams = event.queryStringParameters || {};
  const eventLabel = eventParams.eventName || eventParams.eventId;

  try {
    // Discover Applications table id and field names from metadata (cached)
    if (!cached.tableId || !cached.allowedFields) {
      const metaResponse = await fetch(`https://api.airtable.com/v0/meta/bases/${AIRTABLE_BASE_ID}/tables`, {
        headers: { 'Authorization': `Bearer ${AIRTABLE_API_KEY}` }
      });
      if (!metaResponse.ok) {
        throw new Error(`Failed to fetch table metadata: ${metaResponse.statusText}`);
      }
      const metaData = await metaResponse.json();
      const applicationsTable = metaData.tables.find(t => t.name === 'Applications');
      if (!applicationsTable) {
        return R.notFound('Applications table not found');
      }

      const EXCLUDED = new Set([
        "What's your email address?",
        'Assistance Discounts',
        'Attendee',
        'Attendees'
      ]);

      const includeFieldNames = (applicationsTable.fields || [])
        .map(f => f.name)
        .filter(name => !EXCLUDED.has(name));

      // Make sure Event field is included if not already (needed for filtering)
      if (!includeFieldNames.includes('Event')) {
        includeFieldNames.push('Event');
      }

      cached.tableId = applicationsTable.id;
      cached.allowedFields = { includeFieldNames, excludedSet: EXCLUDED };
    }

    // Fetch all records with pagination
    let allRecords = [];
    let offset = null;

    const { includeFieldNames } = cached.allowedFields;

    // Build filter formula if an event filter is provided
    const eventFilter = resolveEventFilterFromParams(eventParams);
    const filterFormula = eventFilter ? `filterByFormula=${encodeURIComponent(eventFilter)}` : '';
    const hasEventFilter = Boolean(eventFilter);

    if (hasEventFilter) {
      console.log('Filter formula (encoded):', filterFormula);
      console.log('Filter formula (decoded):', eventFilter);
    }

    do {
      const urlBase = `https://api.airtable.com/v0/${AIRTABLE_BASE_ID}/${cached.tableId}`;
      const queryParts = [];

      // Only use fields[] filtering if NOT filtering by event
      // When filtering by event, we need the full Event field data
      if (!hasEventFilter) {
        const fieldsQuery = includeFieldNames.map(name => `fields[]=${encodeURIComponent(name)}`).join('&');
        queryParts.push(fieldsQuery);
      }

      if (filterFormula) {
        queryParts.push(filterFormula);
      }
      let url = `${urlBase}?${queryParts.join('&')}`;
      if (offset) {
        url += `&offset=${offset}`;
      }

      console.log('Airtable request URL:', url);

      const response = await fetch(url, {
        headers: { 'Authorization': `Bearer ${AIRTABLE_API_KEY}` }
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(`Airtable API error: ${err.error?.message || response.statusText}`);
      }

      const data = await response.json();
      console.log('Received records:', data.records?.length || 0);
      if (data.records?.length > 0 && hasEventFilter) {
        console.log('Sample Event field from first record:', data.records[0].fields?.Event);
      }

      // Debug: If we got 0 records with a filter, try fetching without filter to inspect Event field
      if (hasEventFilter && data.records?.length === 0 && !offset) {
        console.log('No records matched filter for event:', eventLabel || 'unknown');
        console.log('Fetching first 5 records without filter to inspect Event fields...');
        const debugUrl = `${urlBase}?maxRecords=5`;
        const debugResponse = await fetch(debugUrl, {
          headers: { 'Authorization': `Bearer ${AIRTABLE_API_KEY}` }
        });
        const debugData = await debugResponse.json();
        if (debugData.records?.length > 0) {
          console.log('Found', debugData.records.length, 'sample records');
          debugData.records.forEach((rec, i) => {
            console.log(`Record ${i} Event field:`, rec.fields?.Event);
          });
          // Collect unique event IDs
          const uniqueEventIds = new Set();
          debugData.records.forEach(rec => {
            if (Array.isArray(rec.fields?.Event)) {
              rec.fields.Event.forEach(id => uniqueEventIds.add(id));
            }
          });
          console.log('Unique event IDs in sample:', Array.from(uniqueEventIds));
        }
      }

      allRecords = allRecords.concat(data.records);
      offset = data.offset;
    } while (offset);

    // If we filtered by event, we got all fields - now remove excluded ones
    if (hasEventFilter) {
      const { excludedSet } = cached.allowedFields;
      allRecords = allRecords.map(rec => {
        const filteredFields = {};
        Object.entries(rec.fields || {}).forEach(([key, value]) => {
          if (!excludedSet.has(key)) {
            filteredFields[key] = value;
          }
        });
        return { ...rec, fields: filteredFields };
      });
    }

    return R.ok({ records: allRecords, count: allRecords.length });
  } catch (error) {
    console.error('Error fetching all applications:', error);
    return R.serverError('Server error', error?.message);
  }
};
