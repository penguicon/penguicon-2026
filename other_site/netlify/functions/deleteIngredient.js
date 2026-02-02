// Netlify Function: deleteIngredient
// Expects JSON body: { ingredientId }
// Deletes an ingredient record from Airtable if it exists.
// Env vars: AIRTABLE_ACCESS_TOKEN, AIRTABLE_BASE_ID, AIRTABLE_INGREDIENTS_TABLE (optional)

const fetch = require('node-fetch');
const R = require('./_utils/response');

exports.handler = async (event) => {
  if(event.httpMethod !== 'POST'){
    return R.json(405, { error: 'Method not allowed' });
  }
  const apiKey = process.env.AIRTABLE_ACCESS_TOKEN;
  const baseId = process.env.AIRTABLE_BASE_ID;
  const tableName = process.env.AIRTABLE_INGREDIENTS_TABLE || 'Ingredients';
  if(!apiKey || !baseId){
    return R.serverError('Server not configured: missing Airtable env vars');
  }
  let body;
  try { body = JSON.parse(event.body || '{}'); } catch(e){
    return R.badRequest('Invalid JSON body');
  }
  const { ingredientId } = body || {};
  if(!ingredientId){
    return R.badRequest('Missing ingredientId');
  }
  try {
    const url = `https://api.airtable.com/v0/${baseId}/${encodeURIComponent(tableName)}/${ingredientId}`;
    const resp = await fetch(url, { method: 'DELETE', headers: { Authorization: `Bearer ${apiKey}` } });
    if(resp.status === 404){
      return R.notFound('Ingredient not found');
    }
    if(!resp.ok){
      const data = await resp.json().catch(()=>({}));
      return R.json(resp.status, { error: data?.error?.message || data?.error || 'Delete failed' });
    }
    return R.ok({ deleted: true, id: ingredientId });
  } catch(e){
    console.error('deleteIngredient error', e);
    return R.serverError(e.message || 'Server error');
  }
};
