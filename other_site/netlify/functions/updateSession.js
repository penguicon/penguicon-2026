exports.handler = async (event, context) => {
  // Only allow POST requests
  if (event.httpMethod !== 'POST') {
  const R = require('./_utils/response');
  return R.json(405, { error: 'Method not allowed' });
  }

  try {
    const { sessionId, formData } = JSON.parse(event.body);
    
    const R = require('./_utils/response');
    if (!sessionId) {
      return R.badRequest('Session ID is required');
    }

    const AIRTABLE_API_KEY = process.env.AIRTABLE_ACCESS_TOKEN;
    const AIRTABLE_BASE_ID = process.env.AIRTABLE_BASE_ID;

    if (!AIRTABLE_API_KEY || !AIRTABLE_BASE_ID) {
      return R.serverError('Airtable configuration missing. Please check environment variables.');
    }

    // Get the Sessions table ID first
    const metaResponse = await fetch(`https://api.airtable.com/v0/meta/bases/${AIRTABLE_BASE_ID}/tables`, {
      headers: {
        'Authorization': `Bearer ${AIRTABLE_API_KEY}`
      }
    });

    if (!metaResponse.ok) {
      throw new Error(`Failed to fetch table metadata: ${metaResponse.statusText}`);
    }

    const metaData = await metaResponse.json();
    const sessionsTable = metaData.tables.find(table => table.name === 'Sessions');
    
    if (!sessionsTable) {
      return R.notFound('Sessions table not found');
    }

    const sessionsTableId = sessionsTable.id;

    // Update the session record
    const updateUrl = `https://api.airtable.com/v0/${AIRTABLE_BASE_ID}/${sessionsTableId}/${sessionId}`;
    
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
      console.error('Airtable update error:', errorData);
  return R.json(response.status, { success: false, error: errorData.error?.message || 'Failed to update session record' });
    }

    const result = await response.json();
    
  return R.ok({ success: true, sessionId, updatedFields: Object.keys(formData) });

  } catch (error) {
    console.error('Function error:', error);
  return R.serverError(error.message);
  }
};
