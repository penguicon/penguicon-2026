const fetch = require('node-fetch');

const DEFAULT_PEOPLE_TABLE = process.env.AIRTABLE_PEOPLE_TABLE_NAME || 'People';
const DEFAULT_NAME_FIELD = 'Name';
const DEFAULT_EXPOSED_FIELDS = [
  'Name',
  'Email',
  'Notes',
  'Applications',
  'Photo',
  'Display Name',
  'Event'
];

const CANONICAL_SYNONYMS = {
  'name': 'Name',
  'full name': 'Name',
  'email': 'Email',
  'e-mail': 'Email',
  'notes': 'Notes',
  'note': 'Notes',
  'applications': 'Applications',
  'application': 'Applications',
  'photo': 'Photo',
  'display name': 'Display Name',
  'displayname': 'Display Name',
  'event': 'Event'
};

const baseMetadataCache = new Map();
const peopleConfigCache = new Map();

async function loadBaseMetadata(baseId, apiKey) {
  if (baseMetadataCache.has(baseId)) {
    return baseMetadataCache.get(baseId);
  }
  const url = `https://api.airtable.com/v0/meta/bases/${baseId}/tables`;
  const resp = await fetch(url, { headers: { Authorization: `Bearer ${apiKey}` } });
  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    throw new Error(`Failed to load Airtable metadata: ${resp.status} ${resp.statusText} ${text}`.trim());
  }
  const data = await resp.json();
  baseMetadataCache.set(baseId, data);
  return data;
}

function buildFallbackConfig({ peopleTableName, nameFieldName }) {
  const canonicalFieldMap = DEFAULT_EXPOSED_FIELDS.reduce((acc, field) => {
    acc[field] = field;
    return acc;
  }, {});
  return {
    peopleTableName: peopleTableName || DEFAULT_PEOPLE_TABLE,
    nameFieldName: nameFieldName || DEFAULT_NAME_FIELD,
    canonicalFieldMap,
    personNameField: DEFAULT_NAME_FIELD,
    requestedFieldNames: DEFAULT_EXPOSED_FIELDS
  };
}

async function resolvePeopleConfig({
  baseId,
  apiKey,
  attendeeTableName,
  peopleTableName = DEFAULT_PEOPLE_TABLE,
  nameFieldName = DEFAULT_NAME_FIELD
}) {
  if (!baseId || !attendeeTableName) {
    return buildFallbackConfig({ peopleTableName, nameFieldName });
  }
  const cacheKey = `${baseId}::${attendeeTableName}`;
  if (peopleConfigCache.has(cacheKey)) {
    return peopleConfigCache.get(cacheKey);
  }

  try {
    const meta = await loadBaseMetadata(baseId, apiKey);
    const tables = meta?.tables || [];
    const attendeeTable = tables.find(t => t.name === attendeeTableName);
    if (!attendeeTable) {
      throw new Error(`Attendees table "${attendeeTableName}" not found in metadata`);
    }
    const nameField = attendeeTable.fields?.find(f => f.name === nameFieldName);
    if (!nameField || !nameField.options?.linkedTableId) {
      throw new Error('Attendee Name field is not configured as a linked record');
    }
    const peopleTable = tables.find(t => t.id === nameField.options.linkedTableId);
    if (!peopleTable) {
      throw new Error(`Linked People table "${nameField.options.linkedTableId}" not found`);
    }

    const canonicalFieldMap = {};
    for (const field of peopleTable.fields || []) {
      const normalized = field.name ? field.name.trim().toLowerCase() : '';
      const canonical = CANONICAL_SYNONYMS[normalized];
      if (canonical) {
        canonicalFieldMap[canonical] = field.name;
      }
    }

    const primaryField = peopleTable.fields?.find(f => f.id === peopleTable.primaryFieldId);
    const personNameField = canonicalFieldMap['Name'] || primaryField?.name || DEFAULT_NAME_FIELD;

    const requestedFieldNames = Array.from(new Set([
      personNameField,
      ...Object.values(canonicalFieldMap)
    ].filter(Boolean)));

    const config = {
      peopleTableId: peopleTable.id,
      peopleTableName: peopleTable.name,
      nameFieldName,
      canonicalFieldMap,
      personNameField,
      requestedFieldNames: requestedFieldNames.length ? requestedFieldNames : DEFAULT_EXPOSED_FIELDS
    };
    peopleConfigCache.set(cacheKey, config);
    return config;
  } catch (error) {
    console.warn('[attendeeNames] Metadata lookup failed, using fallback People table configuration.', error?.message || error);
    const fallback = buildFallbackConfig({ peopleTableName, nameFieldName });
    peopleConfigCache.set(cacheKey, fallback);
    return fallback;
  }
}

function collectLinkedRecordIds(records = [], fieldName = DEFAULT_NAME_FIELD) {
  const ids = new Set();
  for (const record of records) {
    const linked = record?.fields?.[fieldName];
    if (Array.isArray(linked)) {
      for (const id of linked) {
        if (typeof id === 'string' && id.trim()) {
          ids.add(id.trim());
        }
      }
    }
  }
  return Array.from(ids);
}

async function fetchPeopleRecordsByIds({
  baseId,
  apiKey,
  config,
  fallbackTableName,
  ids = [],
  fields = []
}) {
  const uniqueIds = Array.from(new Set(ids));
  if (!uniqueIds.length) return {};

  const headers = { Authorization: `Bearer ${apiKey}` };
  const targetTable = config?.peopleTableId ||
    encodeURIComponent(config?.peopleTableName || fallbackTableName || DEFAULT_PEOPLE_TABLE);
  const baseUrl = `https://api.airtable.com/v0/${baseId}/${targetTable}`;
  const fieldParams = (fields || []).filter(Boolean).map(f => `fields[]=${encodeURIComponent(f)}`).join('&');
  const map = {};
  const chunkSize = 50;

  for (let i = 0; i < uniqueIds.length; i += chunkSize) {
    const chunk = uniqueIds.slice(i, i + chunkSize);
    const filterFormula = `OR(${chunk.map(id => `RECORD_ID()='${id}'`).join(',')})`;
    const url = `${baseUrl}?filterByFormula=${encodeURIComponent(filterFormula)}${fieldParams ? `&${fieldParams}` : ''}`;
    const resp = await fetch(url, { headers });
    if (!resp.ok) {
      const errorText = await resp.text().catch(() => '');
      throw new Error(`Failed to fetch People records: ${resp.status} ${resp.statusText} ${errorText}`.trim());
    }
    const data = await resp.json();
    for (const rec of data.records || []) {
      map[rec.id] = rec.fields || {};
    }
  }

  return map;
}

function mergePeopleFields(records = [], {
  fallbackText = 'Unnamed Attendee',
  config = {},
  peopleMap = {}
} = {}) {
  const nameField = config?.nameFieldName || DEFAULT_NAME_FIELD;
  const personNameField = config?.personNameField || DEFAULT_NAME_FIELD;
  const canonicalFieldMap = config?.canonicalFieldMap || {};
  const exposedFields = DEFAULT_EXPOSED_FIELDS.filter(field => field !== nameField);

  return records.map(record => {
    const original = record?.fields?.[nameField];
    const linkedIds = Array.isArray(original)
      ? original
      : Array.isArray(record?.fields?.[`${nameField}__linkedIds`])
        ? record.fields[`${nameField}__linkedIds`]
        : [];
    const firstLinked = Array.isArray(linkedIds) ? linkedIds[0] : undefined;
    const directString = typeof original === 'string' ? original : '';
    const personFields = firstLinked ? peopleMap[firstLinked] : null;
    const resolvedName = (personFields && personFields[personNameField]) || directString || fallbackText;

    const mergedFields = {
      ...record.fields,
      [`${nameField}__linkedIds`]: Array.isArray(linkedIds) ? linkedIds : [],
      [nameField]: resolvedName
    };

    for (const canonical of exposedFields) {
      const actualName = canonicalFieldMap[canonical] || canonical;
      if (personFields && Object.prototype.hasOwnProperty.call(personFields, actualName)) {
        mergedFields[canonical] = personFields[actualName];
      }
    }

    return { ...record, fields: mergedFields };
  });
}

async function hydrateAttendeeNames(records, {
  baseId,
  apiKey,
  attendeeTableName,
  peopleTableName = DEFAULT_PEOPLE_TABLE,
  fallbackText = 'Unnamed Attendee',
  nameFieldName = DEFAULT_NAME_FIELD
} = {}) {
  if (!Array.isArray(records) || records.length === 0) return records;
  let config;
  try {
    config = await resolvePeopleConfig({
      baseId,
      apiKey,
      attendeeTableName,
      peopleTableName,
      nameFieldName
    });
  } catch (err) {
    console.warn('[attendeeNames] Falling back to default People configuration due to error.', err?.message || err);
    config = buildFallbackConfig({ peopleTableName, nameFieldName });
  }

  const ids = collectLinkedRecordIds(records, nameFieldName);
  if (!ids.length) {
    return mergePeopleFields(records, { fallbackText, config, peopleMap: {} });
  }

  const requestedFields = (config?.requestedFieldNames && config.requestedFieldNames.length)
    ? config.requestedFieldNames
    : DEFAULT_EXPOSED_FIELDS;

  const peopleMap = await fetchPeopleRecordsByIds({
    baseId,
    apiKey,
    config,
    fallbackTableName: peopleTableName,
    ids,
    fields: requestedFields
  });

  return mergePeopleFields(records, { fallbackText, config, peopleMap });
}

module.exports = {
  hydrateAttendeeNames,
  collectLinkedRecordIds
};
