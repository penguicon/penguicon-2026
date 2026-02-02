const fetch = require("node-fetch");
const R = require("./_utils/response");

exports.handler = async (event) => {
  const apiKey = process.env.AIRTABLE_ACCESS_TOKEN;
  const baseId = process.env.AIRTABLE_BASE_ID;

  const url = `https://api.airtable.com/v0/meta/bases/${baseId}/tables`;

  try {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${apiKey}` }
    });
    
  const data = await response.json();
  return R.ok(data);
  } catch (error) {
  console.error("Error in getSchema:", error);
  return R.serverError('Server error', error?.message);
  }
};