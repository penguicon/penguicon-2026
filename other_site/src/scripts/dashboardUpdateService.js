/**
 * Dashboard Update Service
 * Handles complex multi-record update operations
 */

class DashboardUpdateService {
  constructor(state, ui, api, loadingManager = null) {
    this.state = state;
    this.ui = ui;
    this.api = api;
    this.loadingManager = loadingManager || new DashboardLoadingManager(ui, state);
  }

  /**
   * Execute all update operations
   * @param {Object} formData - The form data to update
   * @param {string} accessKey - The access key
   * @returns {Promise<Object>} Update results
   */
  async executeUpdates(formData, accessKey) {
    console.log('DEBUG: executeUpdates called with formData:', formData);
      if (typeof Debug !== 'undefined' && Debug.isEnabled()) Debug.log('DASHBOARD','executeUpdates called with formData', formData);
    const results = {
      attendee: null,
      multiRecords: [],
      volunteerShifts: [],
      errors: []
    };

    try {
      // Update attendee record first
        if (typeof Debug !== 'undefined' && Debug.isEnabled()) Debug.log('DASHBOARD','About to update attendee record');
      results.attendee = await this.updateAttendeeRecord(formData, accessKey);
        if (typeof Debug !== 'undefined' && Debug.isEnabled()) Debug.log('DASHBOARD','Attendee update result', results.attendee);

      // Update multi-record types in parallel
        if (typeof Debug !== 'undefined' && Debug.isEnabled()) Debug.log('DASHBOARD','About to create multi-record update promises');
      const multiRecordPromises = this.createMultiRecordUpdatePromises(formData);
        if (typeof Debug !== 'undefined' && Debug.isEnabled()) Debug.log('DASHBOARD','Multi-record promises created', multiRecordPromises.length);
      results.multiRecords = await Promise.allSettled(multiRecordPromises);
        if (typeof Debug !== 'undefined' && Debug.isEnabled()) Debug.log('DASHBOARD','Multi-record results', results.multiRecords);

      // Handle volunteer shift assignments
        if (typeof Debug !== 'undefined' && Debug.isEnabled()) Debug.log('DASHBOARD','About to update volunteer shifts');
      results.volunteerShifts = await this.updateVolunteerShifts();

      return results;
    } catch (error) {
      console.error('Error in executeUpdates:', error);
      throw error;
    }
  }

  /**
   * Update the attendee record
   * @private
   */
  async updateAttendeeRecord(formData, accessKey) {
    this.loadingManager.startLoading('saveProfile', 'Saving your profile information...');
    
    try {
      // Create a copy of formData WITHOUT multiRecordUpdates
      const { multiRecordUpdates, personUpdates = {}, ...sanitizedData } = formData;
      const changedPersonUpdates = this.extractChangedPersonUpdates(personUpdates);

      // Compute minimal patch against current attendee data if available
      const prev = (this.state && this.state.get) ? (this.state.get('attendeeData')?.attendance?.fields || {}) : {};
      let patch = sanitizedData;
      let usedDiff = false;
      try {
        // Support CommonJS import or global availability
        const diffModule = (typeof require === 'function') ? safelyRequireDiff() : null;
        const compute = (diffModule && diffModule.computeDiff) || (typeof computeDiff === 'function' && computeDiff);
        if (compute) {
          const diffResult = compute(prev, sanitizedData, { treatEmptyStringAsNull: true });
            patch = diffResult.patch;
            usedDiff = true;
            if (diffResult.isEmpty) {
              this.loadingManager.stopLoading('saveProfile');
              return { skipped: true, reason: 'no changes', accessKey };
            }
        }
      } catch (e) {
        console.warn('Diff computation failed (continuing with full payload):', e);
        patch = sanitizedData;
      }
      if (usedDiff) {
          if (typeof Debug !== 'undefined' && Debug.isEnabled()) Debug.log('DASHBOARD','Attendee patch produced by diff', patch);
      }

      // Normalize / sanitize patch before sending to API (e.g., remove or fix multipleRecordLinks)
      patch = this.normalizeAttendeePatch(patch);

      const hasAttendeeChanges = patch && Object.keys(patch).length > 0;
      const hasPersonChanges = changedPersonUpdates && Object.keys(changedPersonUpdates).length > 0;

      // If nothing left to update after normalization, skip
      if (!hasAttendeeChanges && !hasPersonChanges) {
        this.loadingManager.stopLoading('saveProfile');
        return { skipped: true, reason: 'no applicable changes after normalization', accessKey };
      }
      
      const result = await this.api.updateAttendee(accessKey, patch || {}, { personUpdates: changedPersonUpdates });
      this.loadingManager.stopLoading('saveProfile');
      return result;
    } catch (error) {
      this.loadingManager.stopLoading('saveProfile');
      throw error;
    }
  }

  /**
   * Normalize attendee patch payload:
   * - Remove multipleRecordLinks fields (Sessions, Volunteer shifts, Applications) since they are handled separately
   *   via batch update flows. Including them can cause 400 errors if a single string is sent instead of an array.
   * - If we ever decide to allow editing a single linked record inline, wrap lone rec ID strings in an array.
   * @param {Object} patch
   * @returns {Object} normalized patch
   */
  normalizeAttendeePatch(patch) {
    if (!patch || typeof patch !== 'object') return patch;

    let schema = null;
    try {
      schema = (this.state && this.state.get) ? this.state.get('schema') : null;
    } catch (_) {
      schema = null;
    }
    if (!schema || !schema.tables) return patch;

    const attendeesTable = schema?.tables?.find(t => t.name === 'Attendees');
    if (!attendeesTable) return patch; // Nothing we can do

    const fieldTypeById = new Map();
    attendeesTable.fields.forEach(f => fieldTypeById.set(f.id, f.type));

    const normalized = {};
    Object.entries(patch).forEach(([fieldId, value]) => {
      const fType = fieldTypeById.get(fieldId);
      if (fType === 'multipleRecordLinks') {
        // These are managed elsewhere; drop them to avoid accidental overwrite or format errors
        // If in future we want to allow updating, uncomment wrapping logic below.
        // if (typeof value === 'string' && value.startsWith('rec')) value = [value];
        // if (Array.isArray(value)) normalized[fieldId] = value; else return;
        return; // skip
      }
      // Keep other field types as-is
      normalized[fieldId] = value;
    });

    if (typeof Debug !== 'undefined' && Debug.isEnabled()) Debug.log('DASHBOARD','Normalized attendee patch', normalized);
    return normalized;
  }

  extractChangedPersonUpdates(personUpdates) {
    if (!personUpdates || typeof personUpdates !== 'object') return {};
    const prevPerson = (this.state && this.state.get) ? (this.state.get('attendeeData')?.person?.fields || {}) : {};
    const changes = {};
    Object.entries(personUpdates).forEach(([fieldName, value]) => {
      const nextValue = value === undefined ? '' : value;
      const prevValue = prevPerson[fieldName] || '';
      if ((nextValue || '') !== (prevValue || '')) {
        changes[fieldName] = nextValue;
      }
    });
    return changes;
  }

  /**
   * Create promises for multi-record updates
   * @private
   */
  createMultiRecordUpdatePromises(formData) {
    const multiRecordUpdates = formData.multiRecordUpdates || {};
      if (typeof Debug !== 'undefined' && Debug.isEnabled()) Debug.log('DASHBOARD','createMultiRecordUpdatePromises - multiRecordUpdates', multiRecordUpdates);
      if (typeof Debug !== 'undefined' && Debug.isEnabled()) Debug.log('DASHBOARD','multiRecordUpdates.sessions', multiRecordUpdates.sessions);
      if (typeof Debug !== 'undefined' && Debug.isEnabled()) Debug.log('DASHBOARD','Object.entries(multiRecordUpdates.sessions || {})', Object.entries(multiRecordUpdates.sessions || {}));
    const batchUpdates = [];

    // Collect all updates for batch processing
    Object.entries(multiRecordUpdates.sessions || {}).forEach(([sessionId, sessionData]) => {
        if (typeof Debug !== 'undefined' && Debug.isEnabled()) Debug.log('DASHBOARD',`Adding session update - ID: ${sessionId}`, sessionData);
      batchUpdates.push({
        tableName: 'Sessions',
        recordId: sessionId,
        fields: this.sanitizeRecordFields(sessionData)
      });
    });

    Object.entries(multiRecordUpdates['volunteer-shifts'] || {}).forEach(([shiftId, shiftData]) => {
      batchUpdates.push({
        tableName: 'Volunteer shifts',
        recordId: shiftId,
        fields: this.sanitizeRecordFields(shiftData)
      });
    });

    Object.entries(multiRecordUpdates.applications || {}).forEach(([applicationId, applicationData]) => {
      batchUpdates.push({
        tableName: 'Applications',
        recordId: applicationId,
        fields: this.sanitizeRecordFields(applicationData)
      });
    });

    // Return single batch update promise instead of multiple individual promises
    if (batchUpdates.length > 0) {
        if (typeof Debug !== 'undefined' && Debug.isEnabled()) Debug.log('DASHBOARD','Batch updates being sent', JSON.stringify(batchUpdates, null, 2));
      return [
        this.createBatchUpdatePromise(batchUpdates)
      ];
    }
    
    return [];
  }

  /**
   * Create a batch update promise with fallback to individual updates
   * @private
   */
  async createBatchUpdatePromise(updates) {
      if (typeof Debug !== 'undefined' && Debug.isEnabled()) Debug.log('DASHBOARD','createBatchUpdatePromise called with', updates);
    try {
      // Try batch update first
        if (typeof Debug !== 'undefined' && Debug.isEnabled()) Debug.log('DASHBOARD','About to call batchUpdateRecords API');
      const result = await this.api.batchUpdateRecords(updates);
        if (typeof Debug !== 'undefined' && Debug.isEnabled()) Debug.log('DASHBOARD','batchUpdateRecords API result', result);
      return { 
        type: 'BatchUpdate', 
        updateCount: updates.length,
  result, 
  success: !!result.success 
      };
    } catch (error) {
      console.warn('Batch update failed, falling back to individual updates:', error);
      
      // Fallback to individual updates
      const individualResults = [];
      for (const update of updates) {
        try {
          let result;
          switch (update.tableName) {
            case 'Sessions':
              result = await this.api.updateSession(update.recordId, update.fields);
              break;
            case 'Applications':
              result = await this.api.updateApplication(update.recordId, update.fields);
              break;
            case 'Volunteer shifts':
              // Note: Volunteer shift field updates are now handled via batchUpdateRecords
              // Individual volunteer shift assignment changes use batchUpdateVolunteerShifts  
              // This fallback should not normally be reached as volunteer shifts go through batch processing
              throw new Error('Volunteer shift updates should use batch processing');
              break;
            default:
              throw new Error(`Unknown table: ${update.tableName}`);
          }
          individualResults.push({ 
            recordId: update.recordId, 
            tableName: update.tableName,
            success: true, 
            result 
          });
        } catch (individualError) {
          individualResults.push({ 
            recordId: update.recordId, 
            tableName: update.tableName,
            success: false, 
            error: individualError.message 
          });
        }
      }
      
      const successCount = individualResults.filter(r => r.success).length;
      return { 
        type: 'FallbackUpdate', 
        updateCount: updates.length,
        successCount,
        results: individualResults,
        success: successCount === updates.length
      };
    }
  }

  /**
   * Sanitize record field payload before sending to API.
   * - Convert empty string values to null so Airtable will clear numeric / select fields gracefully
   * - Leave booleans and non-empty values intact
   */
  sanitizeRecordFields(fields) {
    if (!fields || typeof fields !== 'object') return fields;
    const sanitized = {};
    Object.entries(fields).forEach(([k, v]) => {
      if (v === '') {
        sanitized[k] = null; // null clears value across field types
      } else {
        sanitized[k] = v;
      }
    });
    return sanitized;
  }

  /**
   * Create a standardized update promise
   * @private
   */
  async createUpdatePromise(type, recordId, updateFn) {
    try {
      const result = await updateFn();
      return { type, recordId, result, success: true };
    } catch (error) {
      console.error(`Error updating ${type} ${recordId}:`, error);
      return { type, recordId, error: error.message, success: false };
    }
  }

  /**
   * Update volunteer shift assignments
   * @private
   */
  async updateVolunteerShifts() {
    this.loadingManager.startLoading('saveVolunteerPrefs', 'Saving your volunteer shift preferences...');
    
    try {
      const volunteerShiftUpdates = this.ui.collectVolunteerShiftChanges();
      
      if (volunteerShiftUpdates.length === 0) {
        this.loadingManager.stopLoading('saveVolunteerPrefs');
        return [];
      }

      // Use batch update instead of individual updates
      const result = await this.api.batchUpdateVolunteerShiftAssignments(
        this.state.get('currentAttendeeId'),
        volunteerShiftUpdates
      );

      this.loadingManager.stopLoading('saveVolunteerPrefs');
      return result.results || [];
      
    } catch (error) {
      this.loadingManager.stopLoading('saveVolunteerPrefs');
      throw error;
    }
  }

  /**
   * Process update results and show appropriate feedback
   * @param {Object} results - The update results
   */
  processResults(results) {
    const failures = [];
    
    // Check multi-record failures (now using batch updates)
    results.multiRecords.forEach(result => {
      if (result.status === 'rejected' || !result.value?.success) {
        if (result.value?.type === 'BatchUpdate') {
          // Surface count of failed items if available
          const failedCount = result.value?.result?.failedCount;
          if (typeof failedCount === 'number' && failedCount > 0) {
            failures.push(`${failedCount} record(s) failed`);
            // Collect per-record table + id for clarity (limit to first 5 to avoid huge alerts)
            const failedRecords = (result.value?.result?.results || []).filter(r => !r.success);
            failedRecords.slice(0,5).forEach(fr => {
              if (fr.tableName && fr.recordId && fr.error) {
                failures.push(`${fr.tableName}:${fr.recordId} (${fr.error})`);
              } else if (fr.tableName && fr.recordId) {
                failures.push(`${fr.tableName}:${fr.recordId}`);
              }
            });
            if (failedRecords.length > 5) failures.push(`...and ${failedRecords.length - 5} more failures`);
          } else {
            failures.push(`${result.value?.updateCount} record updates`);
          }
        } else {
          failures.push(`${result.value?.type} ${result.value?.recordId}`);
        }
      }
    });

    // Check volunteer shift failures
    results.volunteerShifts.forEach(result => {
      if (!result.success) {
        failures.push(`Volunteer shift ${result.shiftId}`);
      }
    });

    // Show appropriate message
    if (failures.length > 0) {
      this.ui.showAlert(`Attendee updated successfully, but some updates failed: ${failures.join(', ')}`, 'warning');
    } else {
      this.ui.showAlert('All updates completed successfully!', 'success');
      this.ui.updateVolunteerShiftTypography();
      this.ui.clearAllDirtyIndicators();
      this.updateVolunteerShiftsState();
    }
  }

  /**
   * Update volunteer shifts state after successful save
   * @private
   */
  updateVolunteerShiftsState() {
    const currentShiftIds = [];
    document.querySelectorAll('input[name^="volunteer-shift-"]:checked').forEach(checkbox => {
      currentShiftIds.push(checkbox.name.replace('volunteer-shift-', ''));
    });
    this.state.updateVolunteerShiftsInitialState(new Set(currentShiftIds));
  }
}

// Safe require wrapper so bundlers without Node's require don't break
function safelyRequireDiff() {
  try {
    // Relative path assumes this file sits alongside diffUtil.js in same scripts directory
    return require('./diffUtil.js');
  } catch (_) {
    return null;
  }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = DashboardUpdateService;
} else {
  window.DashboardUpdateService = DashboardUpdateService;
}
