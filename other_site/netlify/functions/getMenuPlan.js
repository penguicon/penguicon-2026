const fetch = require("node-fetch");
const R = require("./_utils/response");
const { hydrateAttendeeNames } = require("./_utils/attendeeNames");
const { resolveEventFilterFromParams } = require("./_utils/eventFilter");
const {
  normalizeStaffAccessCode,
  isValidStaffAccessCode,
  hasStaffAccessCode
} = require("./_utils/staffAccess");

exports.handler = async (event) => {
  const params = event.queryStringParameters || {};
  const uid = params.uid;
  if (!uid) {
    return R.badRequest('Missing access code');
  }

  const accessCode = normalizeStaffAccessCode(uid);
  if (!isValidStaffAccessCode(accessCode)) {
    return R.badRequest('Access code must be 1-20 characters with no spaces');
  }

  const apiKey = process.env.AIRTABLE_ACCESS_TOKEN;
  const baseId = process.env.AIRTABLE_BASE_ID;
  const tableName = process.env.AIRTABLE_TABLE_NAME;
  const eventsTableName = process.env.AIRTABLE_EVENTS_TABLE_NAME || 'Events';

  try {
    const hasAccess = await hasStaffAccessCode({
      code: accessCode,
      baseId,
      apiKey,
      eventsTableName
    });

    if (!hasAccess) {
      return R.unauthorized('Invalid access code');
    }

    // Helper to fetch all pages for a table
    async function fetchAllRecords(table) {
      const encodedTable = encodeURIComponent(table);
      let url = `https://api.airtable.com/v0/${baseId}/${encodedTable}`;
      const headers = { Authorization: `Bearer ${apiKey}` };
      const all = [];
      let safety = 0;
      while (url && safety < 100) {
        const resp = await fetch(url, { headers });
        const json = await resp.json();
        if (!resp.ok) {
          const msg = json && json.error ? json.error : resp.statusText;
          throw new Error(`Airtable fetch failed for ${table}: ${msg}`);
        }
        if (Array.isArray(json.records)) all.push(...json.records);
        if (json.offset) {
          // Preserve any existing query params while adding offset
          const base = `https://api.airtable.com/v0/${baseId}/${encodedTable}`;
          const sep = url.includes('?') ? '&' : '?';
          url = `${base}${sep}offset=${json.offset}`;
        } else {
          url = null;
        }
        safety++;
      }
      return all;
    }

    const eventFilter = resolveEventFilterFromParams(event?.queryStringParameters);

    // If valid, fetch all the menu planning data
    const [mealsResponse, ingredientsResponse, attendeesResponse, timeslotsResponse, mealIngredientsAll] = await Promise.all([
      // Single-page fetches for smaller tables (optimize later if needed)
      fetch(`https://api.airtable.com/v0/${baseId}/Meals`, { headers: { Authorization: `Bearer ${apiKey}` } }),
      fetch(`https://api.airtable.com/v0/${baseId}/Ingredients`, { headers: { Authorization: `Bearer ${apiKey}` } }),
      fetch(`https://api.airtable.com/v0/${baseId}/${tableName}${eventFilter ? `?filterByFormula=${encodeURIComponent(eventFilter)}` : ''}`, { headers: { Authorization: `Bearer ${apiKey}` } }),
      fetch(`https://api.airtable.com/v0/${baseId}/Timeslots`, { headers: { Authorization: `Bearer ${apiKey}` } }),
      // Ensure we fetch ALL Meal Ingredients pages so PPAs are complete
      fetchAllRecords('Meal Ingredients')
    ]);

    const [mealsData, ingredientsData, attendeesData, timeslotsData] = await Promise.all([
      mealsResponse.json(),
      ingredientsResponse.json(),
      attendeesResponse.json(),
      timeslotsResponse.json()
    ]);

    const attendeesWithNames = await hydrateAttendeeNames(attendeesData.records || [], {
      baseId,
      apiKey,
      attendeeTableName: tableName,
      fallbackText: 'Unnamed Attendee'
    });

    // Filter attendees by Registration Status
    const registeredAttendees = attendeesWithNames.filter(attendee => 
      attendee.fields['Registration Status'] === 'Registered and paid'
    );
    
    // Use registered attendees as available cooks
    // Transform attendee records to match the expected cook format
    const availableCooks = registeredAttendees.map(attendee => ({
      id: attendee.id,
      fields: {
        Name: attendee.fields.Name || 'Unnamed Attendee'
      }
    }));
    
    const menuData = {
      meals: mealsData.records || [],
      ingredients: ingredientsData.records || [],
      mealIngredients: Array.isArray(mealIngredientsAll) ? mealIngredientsAll : [],
      timeslots: timeslotsData.records || [],
      cooks: availableCooks, // Use transformed attendees instead of separate cooks table
      attendeeCount: registeredAttendees.length,
      validatedUid: accessCode
    };

  return R.ok(menuData);

  } catch (error) {
    console.error('Menu planning fetch error:', error);
  return R.serverError('Server error', error?.message);
  }
};
