const fetch = require("node-fetch");
const R = require("./_utils/response");

exports.handler = async (event, context) => {
  // Only allow POST requests
  if (event.httpMethod !== 'POST') {
    return R.json(405, { error: 'Method not allowed' });
  }

  try {
    const { attendeeId, shiftUpdates } = JSON.parse(event.body);
    
    if (!attendeeId || !shiftUpdates || !Array.isArray(shiftUpdates)) {
      return R.badRequest('attendeeId and shiftUpdates array are required');
    }

    const AIRTABLE_API_KEY = process.env.AIRTABLE_ACCESS_TOKEN;
    const AIRTABLE_BASE_ID = process.env.AIRTABLE_BASE_ID;

    if (!AIRTABLE_API_KEY || !AIRTABLE_BASE_ID) {
      return R.serverError('Airtable configuration missing. Please check environment variables.');
    }

    // Get the Volunteer shifts table ID
    const metaResponse = await fetch(`https://api.airtable.com/v0/meta/bases/${AIRTABLE_BASE_ID}/tables`, {
      headers: {
        'Authorization': `Bearer ${AIRTABLE_API_KEY}`
      }
    });

    if (!metaResponse.ok) {
      throw new Error(`Failed to fetch table metadata: ${metaResponse.statusText}`);
    }

    const metaData = await metaResponse.json();
    const volunteerShiftsTable = metaData.tables.find(table => table.name === 'Volunteer shifts');
    
    if (!volunteerShiftsTable) {
      return R.notFound('Volunteer shifts table not found');
    }

    const volunteerShiftsTableId = volunteerShiftsTable.id;

    // Get all shift records in one API call
    const shiftIds = shiftUpdates.map(update => update.shiftId);
    const getShiftsUrl = `https://api.airtable.com/v0/${AIRTABLE_BASE_ID}/${volunteerShiftsTableId}`;
    
    // Fetch shifts with a filter
    const filterFormula = `OR(${shiftIds.map(id => `RECORD_ID()='${id}'`).join(',')})`;
    const getResponse = await fetch(`${getShiftsUrl}?filterByFormula=${encodeURIComponent(filterFormula)}`, {
      headers: { 
        'Authorization': `Bearer ${AIRTABLE_API_KEY}` 
      }
    });
    
    if (!getResponse.ok) {
      const errorData = await getResponse.json();
      return { 
        statusCode: getResponse.status, 
        body: JSON.stringify({ error: errorData.error?.message || 'Failed to fetch shift records' }) 
      };
    }
    
    const shiftsData = await getResponse.json();
    const shiftRecords = {};
    
    // Create a lookup map
    shiftsData.records.forEach(record => {
      shiftRecords[record.id] = record.fields.Assignee || [];
    });

    // Process all updates and prepare batch update
    const recordsToUpdate = [];
    const results = [];

    shiftUpdates.forEach(update => {
      const { shiftId, action } = update;
      const currentAssignees = shiftRecords[shiftId] || [];
      
      let newAssignees;
      if (action === 'add') {
        // Add attendee if not already present
        if (!currentAssignees.includes(attendeeId)) {
          newAssignees = [...currentAssignees, attendeeId];
        } else {
          newAssignees = currentAssignees; // No change needed
        }
      } else if (action === 'remove') {
        // Remove attendee
        newAssignees = currentAssignees.filter(id => id !== attendeeId);
      } else {
        results.push({
          shiftId,
          success: false,
          error: "Invalid action. Must be 'add' or 'remove'"
        });
        return;
      }
      
      // Only update if there's an actual change
      if (JSON.stringify(newAssignees) !== JSON.stringify(currentAssignees)) {
        recordsToUpdate.push({
          id: shiftId,
          fields: {
            Assignee: newAssignees
          }
        });
      }
      
      results.push({
        shiftId,
        action,
        success: true,
        changed: JSON.stringify(newAssignees) !== JSON.stringify(currentAssignees)
      });
    });

    // Execute batch update if there are changes
    if (recordsToUpdate.length > 0) {
      // Process in batches of 10 (Airtable limit)
      const batchSize = 10;
      for (let i = 0; i < recordsToUpdate.length; i += batchSize) {
        const batch = recordsToUpdate.slice(i, i + batchSize);
        
        const updateResponse = await fetch(getShiftsUrl, {
          method: 'PATCH',
          headers: {
            'Authorization': `Bearer ${AIRTABLE_API_KEY}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            records: batch
          })
        });
        
        if (!updateResponse.ok) {
          const errorData = await updateResponse.json();
          throw new Error(`Failed to update batch: ${errorData.error?.message || updateResponse.statusText}`);
        }
      }
    }
    
  return R.ok({ success: true, results, totalUpdates: shiftUpdates.length, actualUpdates: recordsToUpdate.length });
    
  } catch (error) {
    console.error("Error in batch volunteer shift update:", error);
  return R.serverError(error.message);
  }
};
