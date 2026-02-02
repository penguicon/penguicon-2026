const R = require("./_utils/response");
const { getAttendeeBundleByAccessKey } = require("./_utils/attendeeData");

exports.handler = async (event) => {
  const { accessKey } = event.queryStringParameters;
  if (!accessKey) {
    return R.badRequest('Missing access key');
  }

  const apiKey = process.env.AIRTABLE_ACCESS_TOKEN;
  const baseId = process.env.AIRTABLE_BASE_ID;
  try {
    const bundle = await getAttendeeBundleByAccessKey({
      accessKey,
      baseId,
      apiKey,
      attendeeTableName: process.env.AIRTABLE_TABLE_NAME,
      eventsTableName: process.env.AIRTABLE_EVENTS_TABLE_NAME || 'Events'
    });

    if (!bundle) {
      return R.notFound('No record found');
    }
    return R.ok(bundle);
  } catch (error) {
    console.error('Error fetching attendee by access key:', error);
    return R.serverError('Server error', error?.message);
  }
};
