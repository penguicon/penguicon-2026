const fetch = require("node-fetch");
const R = require("./_utils/response");

const EXPECTATIONS_FIELD = `In the "How We Measure Success" part of the Vision page, we briefly outlined five expectations. Please confirm you've read them. What do you think of them?`;
const CITY_FIELD = `What major city are you closest to? (Also please provide state/province if applicable, & country)`;
const PROJECTS_FIELD = `What projects are you working on? What are your specific interests or focus if any? Or to put it another way, what's your deal?`;

const FIELD_MAPS = {
  apply: {
    "applicant-name": "What's your name?",
    "applicant-email": "What's your email address?",
    "applicant-twitter": "What's the username where we can find you on one of your social media accounts?",
    "applicant-get-from": "What do you hope to get out of Fluidity Forum?",
    "applicant-bring-to": "What would you like to create and bring to Fluidity Forum?",
    "applicant-city": CITY_FIELD,
    "applicant-projects": PROJECTS_FIELD,
    "applicant-about": "What else would you like to tell us about yourself?",
    "applicant-finances": "Assistance Discounts",
    "applicant-expectations": EXPECTATIONS_FIELD
  },
  reapply: {
    "reapplicant-name": "What's your name?",
    "reapplicant-email": "What's your email address?",
    "reapplicant-bring-to": "What would you like to create and bring to Fluidity Forum?",
    "reapplicant-finances": "Assistance Discounts"
  }
};

const DEFAULT_EVENT_NAME = "Fluidity Forum 2026";

let cached = {
  applicationsTableId: null,
  eventsTableId: null,
  eventsTableName: null,
  eventRecordId: null,
  eventName: null
};

function parsePayload(eventBody) {
  let body = {};
  try {
    body = JSON.parse(eventBody || "{}");
  } catch {
    return { formName: null, data: {} };
  }

  const payload = typeof body.payload === "string"
    ? (() => {
        try {
          return JSON.parse(body.payload);
        } catch {
          return {};
        }
      })()
    : (body.payload || body);

  const formName = payload.form_name || payload.formName || payload.name || payload?.data?.["form-name"] || null;
  const data = payload.data || payload || {};
  return { formName, data };
}

async function ensureTableIds({ apiKey, baseId, eventsTableName }) {
  if (cached.applicationsTableId && cached.eventsTableId && cached.eventsTableName === eventsTableName) {
    return;
  }

  const metaResponse = await fetch(`https://api.airtable.com/v0/meta/bases/${baseId}/tables`, {
    headers: { Authorization: `Bearer ${apiKey}` }
  });
  if (!metaResponse.ok) {
    throw new Error(`Failed to fetch table metadata: ${metaResponse.statusText}`);
  }
  const metaData = await metaResponse.json();
  const applicationsTable = metaData.tables.find(t => t.name === "Applications");
  const eventsTable = metaData.tables.find(t => t.name === eventsTableName);

  if (!applicationsTable) {
    throw new Error("Applications table not found");
  }
  if (!eventsTable) {
    throw new Error("Events table not found");
  }

  cached.applicationsTableId = applicationsTable.id;
  cached.eventsTableId = eventsTable.id;
  cached.eventsTableName = eventsTableName;
}

async function getEventRecordId({ apiKey, baseId, eventName }) {
  if (cached.eventRecordId && cached.eventName === eventName) {
    return cached.eventRecordId;
  }

  const safeName = String(eventName).replace(/'/g, "\\'");
  const formula = encodeURIComponent(`{Name}='${safeName}'`);
  const url = `https://api.airtable.com/v0/${baseId}/${cached.eventsTableId}?maxRecords=1&filterByFormula=${formula}&fields[]=${encodeURIComponent("Name")}`;

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${apiKey}` }
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(`Airtable API error: ${err.error?.message || response.statusText}`);
  }

  const data = await response.json();
  const recordId = data.records?.[0]?.id || null;
  if (!recordId) {
    throw new Error(`Event record not found for "${eventName}"`);
  }

  cached.eventRecordId = recordId;
  cached.eventName = eventName;
  return recordId;
}

function buildFields(formName, data) {
  const mapping = FIELD_MAPS[formName];
  if (!mapping) return null;

  const fields = {};
  for (const [formKey, airtableField] of Object.entries(mapping)) {
    const rawValue = data[formKey];
    if (rawValue === undefined || rawValue === null || rawValue === "") continue;
    fields[airtableField] = rawValue;
  }
  return fields;
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return R.json(405, { error: "Method not allowed" });
  }

  const { formName, data } = parsePayload(event.body);
  if (!formName) {
    return R.badRequest("Missing form name in payload");
  }

  const fields = buildFields(formName, data);
  if (!fields) {
    return R.badRequest(`Unsupported form: ${formName}`);
  }

  const apiKey = process.env.AIRTABLE_ACCESS_TOKEN;
  const baseId = process.env.AIRTABLE_BASE_ID;
  const eventsTableName = process.env.AIRTABLE_EVENTS_TABLE_NAME || "Events";
  const eventName = process.env.AIRTABLE_APPLICATION_EVENT_NAME || DEFAULT_EVENT_NAME;

  if (!apiKey || !baseId) {
    return R.serverError("Airtable configuration missing. Please check environment variables.");
  }

  try {
    await ensureTableIds({ apiKey, baseId, eventsTableName });
    const eventRecordId = await getEventRecordId({ apiKey, baseId, eventName });
    fields.Event = [eventRecordId];

    const createUrl = `https://api.airtable.com/v0/${baseId}/${cached.applicationsTableId}`;
    const response = await fetch(createUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        records: [{ fields }],
        typecast: true
      })
    });

    const result = await response.json();
    if (!response.ok) {
      const message = result?.error?.message || result?.error || response.statusText;
      return R.json(response.status, { error: message });
    }

    return R.created({ recordId: result.records?.[0]?.id });
  } catch (error) {
    console.error("createApplicationFromForm error:", error);
    return R.serverError(error.message || "Server error");
  }
};
