const fetch = require("node-fetch");
const R = require("./_utils/response");

// Simple cold-start cache for metadata
let cached = { tableId: null };

exports.handler = async (event) => {
  const AIRTABLE_API_KEY = process.env.AIRTABLE_ACCESS_TOKEN;
  const AIRTABLE_BASE_ID = process.env.AIRTABLE_BASE_ID;

  try {
    // Discover Events table id from metadata (cached)
    if (!cached.tableId) {
      const metaResponse = await fetch(`https://api.airtable.com/v0/meta/bases/${AIRTABLE_BASE_ID}/tables`, {
        headers: { 'Authorization': `Bearer ${AIRTABLE_API_KEY}` }
      });
      if (!metaResponse.ok) {
        throw new Error(`Failed to fetch table metadata: ${metaResponse.statusText}`);
      }
      const metaData = await metaResponse.json();
      const eventsTable = metaData.tables.find(t => t.name === 'Events');
      if (!eventsTable) {
        return R.notFound('Events table not found');
      }
      cached.tableId = eventsTable.id;
    }

    // Fetch all events with pagination
    let allRecords = [];
    let offset = null;

    // Only fetch id and Name fields
    const fieldsQuery = ['Name'].map(name => `fields[]=${encodeURIComponent(name)}`).join('&');

    do {
      const urlBase = `https://api.airtable.com/v0/${AIRTABLE_BASE_ID}/${cached.tableId}`;
      let url = `${urlBase}?${fieldsQuery}`;
      if (offset) {
        url += `&offset=${offset}`;
      }

      const response = await fetch(url, {
        headers: { 'Authorization': `Bearer ${AIRTABLE_API_KEY}` }
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(`Airtable API error: ${err.error?.message || response.statusText}`);
      }

      const data = await response.json();
      allRecords = allRecords.concat(data.records);
      offset = data.offset;
    } while (offset);

    // Sort by Name field
    allRecords.sort((a, b) => {
      const nameA = (a.fields?.Name || '').toLowerCase();
      const nameB = (b.fields?.Name || '').toLowerCase();
      return nameA.localeCompare(nameB);
    });

    return R.ok({ records: allRecords, count: allRecords.length });
  } catch (error) {
    console.error('Error fetching all events:', error);
    return R.serverError('Server error', error?.message);
  }
};
