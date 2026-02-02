const fetch = require("node-fetch");
const R = require("./_utils/response");

// Simple cold-start cache for metadata to reduce repeated meta calls
let cached = { tableId: null, allowedFields: null };

exports.handler = async (event) => {
  const { id } = event.queryStringParameters || {};
  if (!id) {
    return R.badRequest('Missing application id');
  }

  const AIRTABLE_API_KEY = process.env.AIRTABLE_ACCESS_TOKEN;
  const AIRTABLE_BASE_ID = process.env.AIRTABLE_BASE_ID;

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

      cached.tableId = applicationsTable.id;
      cached.allowedFields = { includeFieldNames, excludedSet: EXCLUDED };
    }

    // Try the list endpoint with filterByFormula and explicit fields[] allowlist
    const { includeFieldNames, excludedSet } = cached.allowedFields;
    const fieldsQuery = includeFieldNames.map(name => `fields[]=${encodeURIComponent(name)}`).join('&');
    const formula = encodeURIComponent(`RECORD_ID()='${id}'`);
    const listUrl = `https://api.airtable.com/v0/${AIRTABLE_BASE_ID}/${cached.tableId}?filterByFormula=${formula}${fieldsQuery ? `&${fieldsQuery}` : ''}`;
    let response = await fetch(listUrl, { headers: { 'Authorization': `Bearer ${AIRTABLE_API_KEY}` } });

    if (response.ok) {
      const data = await response.json();
      const record = (data.records || [])[0];
      if (record) return R.ok(record);
      // If not found, return 404
      return R.notFound('Application not found');
    }

    // Fallback: retrieve full record and sanitize server-side
    const recUrl = `https://api.airtable.com/v0/${AIRTABLE_BASE_ID}/${cached.tableId}/${id}`;
    response = await fetch(recUrl, { headers: { 'Authorization': `Bearer ${AIRTABLE_API_KEY}` } });
    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(`Airtable API error: ${err.error?.message || response.statusText}`);
    }
    const record = await response.json();
    if (record && record.fields) {
      for (const key of Object.keys(record.fields)) {
        if (cached.allowedFields.excludedSet.has(key)) delete record.fields[key];
      }
    }
    return R.ok(record);
  } catch (error) {
    console.error('Error fetching application by id:', error);
    return R.serverError('Server error', error?.message);
  }
};
