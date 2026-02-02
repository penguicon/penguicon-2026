const fetch = require("node-fetch");
const R = require("./_utils/response");

exports.handler = async (event, context) => {
  // Only allow POST requests
  if (event.httpMethod !== 'POST') {
    return R.json(405, { error: 'Method not allowed' });
  }

  try {
    const { recordId, formData } = JSON.parse(event.body);
    
    if (!recordId) {
      return R.badRequest('Record ID is required');
    }

    const AIRTABLE_API_KEY = process.env.AIRTABLE_ACCESS_TOKEN;
    const AIRTABLE_BASE_ID = process.env.AIRTABLE_BASE_ID;

    if (!AIRTABLE_API_KEY || !AIRTABLE_BASE_ID) {
      return R.serverError('Airtable configuration missing. Please check environment variables.');
    }

    // Get the Applications table ID first
    const metaResponse = await fetch(`https://api.airtable.com/v0/meta/bases/${AIRTABLE_BASE_ID}/tables`, {
      headers: {
        'Authorization': `Bearer ${AIRTABLE_API_KEY}`
      }
    });

    if (!metaResponse.ok) {
      throw new Error(`Failed to fetch table metadata: ${metaResponse.statusText}`);
    }

    const metaData = await metaResponse.json();
    const applicationsTable = metaData.tables.find(table => table.name === 'Applications');
    
    if (!applicationsTable) {
      return R.notFound('Applications table not found');
    }

    const applicationsTableId = applicationsTable.id;

    // Update the application record
    const updateUrl = `https://api.airtable.com/v0/${AIRTABLE_BASE_ID}/${applicationsTableId}/${recordId}`;
    
    const response = await fetch(updateUrl, {
      method: 'PATCH',
      headers: {
        'Authorization': `Bearer ${AIRTABLE_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        fields: formData
      })
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(`Airtable API error: ${errorData.error?.message || response.statusText}`);
    }

    const result = await response.json();
    
  return R.ok({ success: true, recordId, updatedFields: Object.keys(formData) });

  } catch (error) {
    console.error('Function error:', error);
  return R.serverError(error.message, undefined);
  }
};
