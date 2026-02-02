/**
 * Dashboard API Module
 * Handles all API calls to Netlify functions and Airtable
 */

// Prefer shared ApiClient if available
const Api = (typeof require === 'function')
  ? (function tryRequire() { try { return require('./shared/apiClient.js'); } catch (_) { return (typeof ApiClient !== 'undefined' ? ApiClient : null); } })()
  : (typeof ApiClient !== 'undefined' ? ApiClient : null);

class DashboardAPI {
  /**
   * Fetch attendee data by access key
   * @param {string} accessKey - The attendee's access key
   * @returns {Promise<Object>} The attendee data
   */
  static async getAttendee(accessKey) {
    if (!accessKey) {
      throw new Error('Access key is required');
    }

    try {
  const url = `/.netlify/functions/getAttendee?accessKey=${accessKey}`;
  let data = Api ? await Api.get(url) : await (await fetch(url)).json();
  if (data && data.ok === false) throw new Error(data.error || 'Failed to fetch attendee');
  if (data && data.error) throw new Error(data.error);
  return (data && data.data !== undefined) ? data.data : data;
    } catch (error) {
      console.error('Error fetching attendee:', error);
      throw error;
    }
  }

  /**
   * Fetch schema data for table structure
   * @returns {Promise<Object>} The schema data
   */
  static async getSchema() {
    try {
      const url = '/.netlify/functions/getSchema';
  let data = Api ? await Api.get(url) : await (await fetch(url)).json();
  if (data && data.ok === false) throw new Error(data.error || 'Failed to fetch schema');
  if (data && data.error) throw new Error(data.error);
  const payload = (data && data.data !== undefined) ? data.data : data;
  if (!payload.tables) throw new Error('Invalid schema response: no tables found');
  return payload;
    } catch (error) {
      console.error('Error fetching schema:', error);
      throw error;
    }
  }

  /**
   * Fetch linked records by table ID and filter
   * @param {string} tableId - The Airtable table ID
   * @param {string} filter - The filter formula
   * @returns {Promise<Object>} The linked records data
   */
  static async getLinkedRecords(tableId, filter) {
    if (!tableId) {
      throw new Error('Table ID is required');
    }

    try {
  const encodedFilter = encodeURIComponent(filter || 'TRUE()');
  const url = `/.netlify/functions/getLinkedRecords?tableId=${tableId}&filter=${encodedFilter}`;
  let data = Api ? await Api.get(url) : await (await fetch(url)).json();
  if (data && data.ok === false) throw new Error(data.error || 'Failed to fetch linked records');
  if (data && data.error) throw new Error(data.error);
  return (data && data.data !== undefined) ? data.data : data;
    } catch (error) {
      console.error('Error fetching linked records:', error);
      throw error;
    }
  }

  /**
   * Update attendee record
   * @param {string} accessKey - The attendee's access key
   * @param {Object} formData - The form data to update
   * @returns {Promise<Object>} The update result
   */
  static async updateAttendee(accessKey, formData, options = {}) {
    if (!accessKey || !formData) {
      throw new Error('Access key and form data are required');
    }
    const { personUpdates } = options;

    try {
  const url = '/.netlify/functions/updateAttendee';
  const body = { accessKey, formData };
  if (personUpdates && Object.keys(personUpdates).length > 0) {
    body.personUpdates = personUpdates;
  }
  const result = Api ? await Api.postJSON(url, body) : await (await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
  if (result && result.ok === false) throw new Error(result.error || 'Update failed');
  if (!result.success) throw new Error(result.error || 'Update failed');
  return (result && result.data !== undefined) ? result.data : result;
    } catch (error) {
      console.error('Error updating attendee:', error);
      throw error;
    }
  }

  /**
   * Update a session record
   * @param {string} sessionId - The session ID
   * @param {Object} sessionData - The session data to update
   * @returns {Promise<Object>} The update result
   */
  static async updateSession(sessionId, sessionData) {
    try {
      const url = '/.netlify/functions/updateSession';
      const body = { sessionId, formData: sessionData };
  const result = Api ? await Api.postJSON(url, body) : await (await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
  if (result && result.ok === false) throw new Error(result.error || 'Session update failed');
  if (!result.success) throw new Error(result.error || 'Session update failed');
  return (result && result.data !== undefined) ? result.data : result;
    } catch (error) {
      console.error('Error updating session:', error);
      throw error;
    }
  }



  /**
   * Update an application record
   * @param {string} applicationId - The application ID
   * @param {Object} applicationData - The application data to update
   * @returns {Promise<Object>} The update result
   */
  static async updateApplication(applicationId, applicationData) {
    try {
      const url = '/.netlify/functions/updateApplication';
      const body = { recordId: applicationId, formData: applicationData };
  const result = Api ? await Api.postJSON(url, body) : await (await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
  if (result && result.ok === false) throw new Error(result.error || 'Application update failed');
  return (result && result.data !== undefined) ? result.data : result;
    } catch (error) {
      console.error('Error updating application:', error);
      throw error;
    }
  }



  /**
   * Batch update multiple records across different tables
   * @param {Array} updates - Array of update objects {tableName, recordId, fields}
   * @returns {Promise<Object>} The batch update result
   */
  static async batchUpdateRecords(updates) {
    if (!updates || !Array.isArray(updates)) {
      throw new Error('Updates array is required');
    }

    console.log('DEBUG: batchUpdateRecords called with:', JSON.stringify(updates, null, 2));

    try {
      const url = '/.netlify/functions/batchUpdateRecords';
      const body = { updates };
      const result = Api ? await Api.postJSON(url, body) : await (await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
      if (result && result.ok === false) throw new Error(result.error || 'Batch update failed');
      if (!result.success) throw new Error(result.error || 'Batch update failed');
      return (result && result.data !== undefined) ? result.data : result;
    } catch (error) {
      console.error('Error in batch update:', error);
      throw error;
    }
  }

  /**
   * Batch update volunteer shift assignments
   * @param {string} attendeeId - The attendee ID
   * @param {Array} shiftUpdates - Array of {shiftId, action} objects
   * @returns {Promise<Object>} The batch update result
   */
  static async batchUpdateVolunteerShiftAssignments(attendeeId, shiftUpdates) {
    if (!attendeeId || !shiftUpdates || !Array.isArray(shiftUpdates)) {
      throw new Error('Attendee ID and shift updates array are required');
    }

    try {
      const url = '/.netlify/functions/batchUpdateVolunteerShifts';
      const body = { attendeeId, shiftUpdates };
      const result = Api ? await Api.postJSON(url, body) : await (await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
      if (result && result.ok === false) throw new Error(result.error || 'Batch volunteer shift update failed');
      if (!result.success) throw new Error(result.error || 'Batch volunteer shift update failed');
      return (result && result.data !== undefined) ? result.data : result;
    } catch (error) {
      console.error('Error in batch volunteer shift update:', error);
      throw error;
    }
  }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = DashboardAPI;
} else {
  window.DashboardAPI = DashboardAPI;
}
