const fetch = require("node-fetch");
const R = require("./_utils/response");

const PEOPLE_FIELD_MAPPINGS = {
  fld8jGRgnSI7siWle: 'Email',
  Email: 'Email',
  fldnszGL1Mcl5lusl: 'Notes',
  Notes: 'Notes',
  fldaLU5w4a8LSu3S2: 'Applications',
  Applications: 'Applications',
  Photo: 'Photo'
};

const PHOTO_FIELD_ID_OVERRIDE = process.env.AIRTABLE_ATTENDEE_PHOTO_FIELD_ID;
if (PHOTO_FIELD_ID_OVERRIDE) {
  PEOPLE_FIELD_MAPPINGS[PHOTO_FIELD_ID_OVERRIDE] = 'Photo';
}

function splitUpdatePayload(payload = {}) {
  const { multiRecordUpdates, ...rawFields } = payload;
  const attendeeFields = {};
  const peopleFields = {};

  for (const [fieldId, value] of Object.entries(rawFields)) {
    const mappedName = PEOPLE_FIELD_MAPPINGS[fieldId];
    if (mappedName) {
      peopleFields[mappedName] = value;
    } else {
      attendeeFields[fieldId] = value;
    }
  }

  return { attendeeFields, peopleFields };
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return R.json(405, { error: 'Method Not Allowed' });
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch (_) {
    return R.badRequest('Invalid JSON body');
  }

  const { accessKey, formData, patch, personUpdates } = body;
  const payload = formData || patch;

  if (!accessKey || !payload || typeof payload !== 'object') {
    return R.badRequest('Missing parameters');
  }

  const apiKey = process.env.AIRTABLE_ACCESS_TOKEN;
  const baseId = process.env.AIRTABLE_BASE_ID;
  const attendeeTableName = process.env.AIRTABLE_TABLE_NAME;
  const peopleTableName = process.env.AIRTABLE_PEOPLE_TABLE_NAME || 'People';

  if (!apiKey || !baseId || !attendeeTableName) {
    return R.serverError('Missing Airtable configuration');
  }

  const encodedAttendeeTable = encodeURIComponent(attendeeTableName);
  const encodedPeopleTable = encodeURIComponent(peopleTableName);
  const sanitizedKey = String(accessKey).replace(/'/g, "\\'");
  const filterFormula = encodeURIComponent(`{Access key}='${sanitizedKey}'`);
  const searchUrl = `https://api.airtable.com/v0/${baseId}/${encodedAttendeeTable}?filterByFormula=${filterFormula}`;

  try {
    // Find the attendee record
    const searchResponse = await fetch(searchUrl, {
      headers: { Authorization: `Bearer ${apiKey}` }
    });
    if (!searchResponse.ok) {
      const errText = await searchResponse.text().catch(() => '');
      throw new Error(`Lookup failed: ${searchResponse.status} ${searchResponse.statusText} ${errText}`);
    }
    const searchData = await searchResponse.json();
    const attendeeRecord = (searchData.records || [])[0];

    if (!attendeeRecord) {
      return R.notFound('Record not found');
    }

    const attendeeRecordId = attendeeRecord.id;
    const linkedNameField = attendeeRecord.fields?.[ 'Name__linkedIds' ] || attendeeRecord.fields?.[ 'Name' ];
    const linkedPeopleIds = Array.isArray(linkedNameField) ? linkedNameField : [];
    const peopleRecordId = linkedPeopleIds[0];

  const { attendeeFields, peopleFields } = splitUpdatePayload(payload);
  const mergedPeopleFields = { ...peopleFields };
  if (personUpdates && typeof personUpdates === 'object') {
    for (const [fieldName, value] of Object.entries(personUpdates)) {
      if (fieldName) {
        mergedPeopleFields[fieldName] = value === '' ? null : value;
      }
    }
  }
  const attendeeFieldCount = Object.keys(attendeeFields).length;
  const peopleFieldCount = Object.keys(mergedPeopleFields).length;

    if (attendeeFieldCount === 0 && peopleFieldCount === 0) {
      return R.ok({ success: true, skipped: true, reason: 'no applicable fields' });
    }

    const headers = {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    };

    // Update attendee table if needed
    if (attendeeFieldCount > 0) {
      const updateUrl = `https://api.airtable.com/v0/${baseId}/${encodedAttendeeTable}/${attendeeRecordId}`;
      const updateResponse = await fetch(updateUrl, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ fields: attendeeFields })
      });

      if (!updateResponse.ok) {
        const errorPayload = await updateResponse.json().catch(() => ({}));
        return R.json(updateResponse.status, { error: errorPayload.error || 'Attendee update failed' });
      }
    }

    // Update linked People record if needed
    if (peopleFieldCount > 0) {
      if (!peopleRecordId) {
        return R.serverError('Linked People record missing for attendee');
      }

      const peopleUrl = `https://api.airtable.com/v0/${baseId}/${encodedPeopleTable}/${peopleRecordId}`;
      const peopleResponse = await fetch(peopleUrl, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ fields: mergedPeopleFields })
      });

      if (!peopleResponse.ok) {
        const errorPayload = await peopleResponse.json().catch(() => ({}));
        return R.json(peopleResponse.status, { error: errorPayload.error || 'People update failed' });
      }
    }

    return R.ok({
      success: true,
      updated: {
        attendee: attendeeFieldCount > 0,
        people: peopleFieldCount > 0
      }
    });
  } catch (error) {
    console.error("Error in updateAttendee:", error);
    return R.serverError('Server error', error?.message);
  }
};
