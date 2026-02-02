const fetch = require("node-fetch");
const R = require("./_utils/response");

exports.handler = async (event, context) => {
  // Only allow POST requests
  if (event.httpMethod !== 'POST') {
    return R.json(405, { error: 'Method not allowed' });
  }

  try {
    const { updates } = JSON.parse(event.body);
    
    if (!updates || !Array.isArray(updates)) {
      return R.badRequest('Updates array is required');
    }

    const AIRTABLE_API_KEY = process.env.AIRTABLE_ACCESS_TOKEN;
    const AIRTABLE_BASE_ID = process.env.AIRTABLE_BASE_ID;

    if (!AIRTABLE_API_KEY || !AIRTABLE_BASE_ID) {
      return R.serverError('Airtable configuration missing. Please check environment variables.');
    }

    // Get table metadata once for all operations
    const metaResponse = await fetch(`https://api.airtable.com/v0/meta/bases/${AIRTABLE_BASE_ID}/tables`, {
      headers: {
        'Authorization': `Bearer ${AIRTABLE_API_KEY}`
      }
    });

    if (!metaResponse.ok) {
      throw new Error(`Failed to fetch table metadata: ${metaResponse.statusText}`);
    }

    const metaData = await metaResponse.json();
    const tableMap = {};
    
    // Create a lookup map for table names to IDs
    metaData.tables.forEach(table => {
      tableMap[table.name] = table.id;
    });

    // Group updates by table for batch processing
    const updatesByTable = {};
    
    updates.forEach(update => {
      const { tableName, recordId, fields } = update;
      
      if (!tableMap[tableName]) {
        throw new Error(`Table '${tableName}' not found`);
      }
      
      const tableId = tableMap[tableName];
      
      if (!updatesByTable[tableId]) {
        updatesByTable[tableId] = {
          tableName,
          records: []
        };
      }
      
      updatesByTable[tableId].records.push({
        id: recordId,
        fields: fields
      });
    });

  // Execute batch updates for each table
  const results = [];
    
  for (const [tableId, tableData] of Object.entries(updatesByTable)) {
      try {
        // Airtable batch update can handle up to 10 records at once
        const batchSize = 10;
        const batches = [];
        
        for (let i = 0; i < tableData.records.length; i += batchSize) {
          batches.push(tableData.records.slice(i, i + batchSize));
        }
        
        for (const batch of batches) {
          const updateUrl = `https://api.airtable.com/v0/${AIRTABLE_BASE_ID}/${tableId}`;
          
          const response = await fetch(updateUrl, {
            method: 'PATCH',
            headers: {
              'Authorization': `Bearer ${AIRTABLE_API_KEY}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              records: batch
            })
          });

          if (!response.ok) {
            const errorData = await response.json();
            throw new Error(`Airtable API error for ${tableData.tableName}: ${errorData.error?.message || response.statusText}`);
          }

          const batchResult = await response.json();
          
          batchResult.records.forEach(r => {
            results.push({
              tableName: tableData.tableName,
              success: true,
              recordId: r.id,
              fieldsUpdated: Object.keys(r.fields || {})
            });
          });
        }
        
      } catch (error) {
        console.error(`Error updating ${tableData.tableName}:`, error);
        // Record a failure entry for each attempted record so UI can surface per-record issues
        tableData.records.forEach(r => {
          results.push({
            tableName: tableData.tableName,
            success: false,
            recordId: r.id,
            error: error.message
          });
        });
      }
    }
    // Determine overall success (all individual results succeeded)
    const overallSuccess = results.every(r => r.success);
    const failedCount = results.filter(r => !r.success).length;
    const payload = { 
      success: overallSuccess, 
      results, 
      totalUpdates: updates.length,
      failedCount
    };
    // If any failures, still return 200 (partial success) but mark success false so frontend can show warning
  return R.ok(payload);

  } catch (error) {
    console.error('Batch update function error:', error);
  return R.serverError(error.message);
  }
};
