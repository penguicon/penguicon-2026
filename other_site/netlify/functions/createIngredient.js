// Netlify Function: createIngredient
// Persists a new Ingredient record to Airtable.
// Expects JSON body: { name, unit, category }
// Environment variables required:
//   AIRTABLE_ACCESS_TOKEN  (PAT or API Key)
//   AIRTABLE_BASE_ID       (Base ID)
//   AIRTABLE_INGREDIENTS_TABLE (optional; defaults to 'Ingredients')
// Returns: { ingredient: { id, fields: { Name, Unit, Category } } }

const fetch = require('node-fetch');
const R = require('./_utils/response');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return R.json(405, { error: 'Method not allowed' });
  }

  const apiKey = process.env.AIRTABLE_ACCESS_TOKEN;
  const baseId = process.env.AIRTABLE_BASE_ID;
  const tableName = process.env.AIRTABLE_INGREDIENTS_TABLE || 'Ingredients';

  if(!apiKey || !baseId){
    return R.serverError('Server not configured: missing Airtable env vars');
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch(parseErr){
    return R.badRequest('Invalid JSON body');
  }

  const { name, unit, category } = body || {};
  if(!name || !unit || !category){
    return R.badRequest('Missing required fields: name, unit, category');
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
        records: [ { fields: { Name: name, Unit: unit, Category: category } } ],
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
    return R.created({ ingredient: created });
  } catch(e){
    console.error('createIngredient error', e);
    return R.serverError(e.message || 'Server error');
  }
};
