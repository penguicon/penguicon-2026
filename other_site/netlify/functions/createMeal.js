// Netlify Function: createMeal
// Creates a new Meal record in Airtable.
// Expects JSON body: { name } (optional additional fields may be added later)
// Env vars:
//   AIRTABLE_ACCESS_TOKEN, AIRTABLE_BASE_ID, AIRTABLE_MEALS_TABLE (default 'Meals')

const fetch = require('node-fetch');
const R = require('./_utils/response');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return R.json(405, { error: 'Method not allowed' });
  }

  const apiKey = process.env.AIRTABLE_ACCESS_TOKEN;
  const baseId = process.env.AIRTABLE_BASE_ID;
  const tableName = process.env.AIRTABLE_MEALS_TABLE || 'Meals';

  if(!apiKey || !baseId){
    return R.serverError('Server not configured: missing Airtable env vars');
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch(parseErr){
    return R.badRequest('Invalid JSON body');
  }

  const { name } = body || {};
  if(!name || !String(name).trim()){
    return R.badRequest('Missing required field: name');
  }

  try {
    const url = `https://api.airtable.com/v0/${baseId}/${encodeURIComponent(tableName)}`;
    const airtableResp = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        records: [ { fields: { Name: String(name).trim() } } ],
        typecast: true
      })
    });

    const data = await airtableResp.json();
    if(!airtableResp.ok){
      const message = data?.error?.message || data?.error || 'Airtable create failed';
      return R.json(airtableResp.status, { error: message });
    }

    const created = (data.records && data.records[0]) || null;
    if(!created){
      return R.serverError('No record returned from Airtable');
    }
    return R.created({ meal: created });
  } catch(e){
    console.error('createMeal error', e);
    return R.serverError(e.message || 'Server error');
  }
};
