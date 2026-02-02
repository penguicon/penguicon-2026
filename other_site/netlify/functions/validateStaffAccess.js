const R = require('./_utils/response');
const {
  normalizeStaffAccessCode,
  isValidStaffAccessCode,
  hasStaffAccessCode
} = require('./_utils/staffAccess');

exports.handler = async (event) => {
  const params = event.queryStringParameters || {};
  const rawCode = params.code || '';
  const accessCode = normalizeStaffAccessCode(rawCode);

  if (!accessCode) {
    return R.badRequest('Missing access code');
  }
  if (!isValidStaffAccessCode(accessCode)) {
    return R.badRequest('Access code must be 1-20 characters with no spaces');
  }

  const apiKey = process.env.AIRTABLE_ACCESS_TOKEN;
  const baseId = process.env.AIRTABLE_BASE_ID;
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

    return R.ok({ valid: true });
  } catch (error) {
    console.error('Error validating staff access code:', error);
    return R.serverError('Server error', error?.message);
  }
};
