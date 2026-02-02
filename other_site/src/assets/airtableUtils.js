/**
 * Shared Airtable utilities for all data-driven pages
 * Provides common functionality for API calls, error handling, and data processing
 */

class AirtableUtils {
  constructor() {
    this.baseUrl = '/.netlify/functions/';
    this.defaultHeaders = {
      'Content-Type': 'application/json'
    };
  }

  /**
   * Generic API call wrapper with error handling
   * @param {string} endpoint - The API endpoint (without base URL)
   * @param {Object} options - Fetch options
   * @returns {Promise<Object>} Response data
   */
  async apiCall(endpoint, options = {}) {
    const url = `${this.baseUrl}${endpoint}`;
    
    try {
      const response = await fetch(url, {
        headers: this.defaultHeaders,
        ...options
      });

      const contentType = (response.headers && response.headers.get && response.headers.get('content-type')) || '';
      let payload;
      if (contentType.includes('application/json')) {
        payload = await response.json();
      } else {
        // Non-JSON (often an HTML 404 page if Netlify functions aren't running in dev)
        const text = await response.text();
        const hint = response.status === 404 ? ' - Function not found. If developing locally, run `netlify dev`.' : '';
        const snippet = text ? `: ${text.slice(0, 120)}` : '';
        throw new Error(`HTTP ${response.status}${hint}${snippet}`);
      }

      if (!response.ok) {
        throw new Error(payload.error || `HTTP ${response.status}: ${response.statusText}`);
      }

      return payload;
    } catch (error) {
      console.error(`API call failed for ${endpoint}:`, error);
      throw error;
    }
  }

  /**
   * Get a single attendee by access key
   * @param {string} accessKey - The attendee's access key
   * @returns {Promise<Object>} Attendee record
   */
  async getAttendee(accessKey) {
    if (!accessKey) {
      throw new Error('Access key is required');
    }

    return this.apiCall(`getAttendee?accessKey=${encodeURIComponent(accessKey)}`);
  }

  /**
   * Get all attendees
   * @returns {Promise<Object>} All attendee records with count
   */
  async getAllAttendees(filter) {
    return this.apiCall(this.appendEventFilter('getAllAttendees', filter));
  }

  /**
   * Get attendees filtered by registration status
   * @param {string} status
   */
  async getAttendeesByStatus(status, filter) {
    if (!status) throw new Error('Status is required');
    const base = `getAttendeesByStatus?status=${encodeURIComponent(status)}`;
    return this.apiCall(this.appendEventFilter(base, filter));
  }

  /**
   * Get a single application record by ID
   * @param {string} id - Application record id
   * @returns {Promise<Object>} Application record
   */
  async getApplicationById(id) {
    if (!id) throw new Error('Application id is required');
    return this.apiCall(`getApplicationById?id=${encodeURIComponent(id)}`);
  }

  /**
   * Get all applications
   * @param {Object|string} filter - Optional { eventId?, eventName? } or eventId string
   * @returns {Promise<Object>} All application records with count
   */
  async getAllApplications(filter) {
    if (filter && typeof filter === 'object') {
      return this.apiCall(this.appendEventFilter('getAllApplications', filter));
    }
    if (typeof filter === 'string' && filter.trim()) {
      return this.apiCall(`getAllApplications?eventId=${encodeURIComponent(filter)}`);
    }
    return this.apiCall('getAllApplications');
  }

  /**
   * Get all events
   * @returns {Promise<Object>} All event records with count
   */
  async getAllEvents() {
    return this.apiCall('getAllEvents');
  }

  /**
   * Get menu plan data
   * @param {string} uid - Menu plan access code
   * @returns {Promise<Object>} Menu plan data
   */
  async getMenuPlan(uid, filter) {
    if (!uid) {
      throw new Error('Menu plan access code is required');
    }

    return this.apiCall(this.appendEventFilter(`getMenuPlan?uid=${encodeURIComponent(uid)}`, filter));
  }


  /**
   * Update attendee record
   * @param {string} recordId - The record ID to update
   * @param {Object} fields - Fields to update
   * @returns {Promise<Object>} Updated record
   */
  async updateAttendee(recordId, fields) {
    return this.apiCall('updateAttendee', {
      method: 'POST',
      body: JSON.stringify({ recordId, fields })
    });
  }

  /**
   * Get volunteer shifts (requires event filter)
   * @param {Object} filter - { eventId?, eventName? }
   */
  async getVolunteerShifts(filter) {
    return this.apiCall(this.appendEventFilter('getVolunteerShifts', filter));
  }

  /**
   * Batch update multiple records
   * @param {Array} updates - Array of update objects
   * @returns {Promise<Object>} Update results
   */
  async batchUpdateRecords(updates) {
    return this.apiCall('batchUpdateRecords', {
      method: 'POST',
      body: JSON.stringify({ updates })
    });
  }

  /**
   * Update meal record
   * @param {string} mealId - The meal ID to update
   * @param {Object} updates - Updates to apply
   * @returns {Promise<Object>} Updated meal
   */
  async updateMeal(mealId, updates) {
    return this.apiCall('updateMeal', {
      method: 'POST',
      body: JSON.stringify({ mealId, ...updates })
    });
  }

  appendEventFilter(endpoint, filter) {
    if (!filter || typeof filter !== 'object') return endpoint;
    const params = [];
    if (filter.eventId) params.push(`eventId=${encodeURIComponent(filter.eventId)}`);
    if (filter.eventName) params.push(`eventName=${encodeURIComponent(filter.eventName)}`);
    if (!params.length) return endpoint;
    const sep = endpoint.includes('?') ? '&' : '?';
    return `${endpoint}${sep}${params.join('&')}`;
  }
}

/**
 * Shared UI utilities for consistent user experience
 */
class UIUtils {
  /**
   * Show alert message
   * @param {string} message - Alert message
   * @param {string} type - Alert type ('error', 'success', 'info')
   * @param {string} alertElementId - ID of the alert element
   */
  static showAlert(message, type = 'error', alertElementId = 'alert') {
    const alertElement = document.getElementById(alertElementId);
    if (alertElement) {
      alertElement.textContent = message;
      alertElement.className = `form-alert show ${type}`;
    }
  }

  /**
   * Show a normalized API error using standardized envelopes
   * @param {any} error - Error object (may include payload/status from ApiClient)
   * @param {string} defaultMessage - Fallback message if none found
   * @param {string} alertElementId - ID of the alert element
   */
  static showApiError(error, defaultMessage = 'Something went wrong.', alertElementId = 'alert') {
    // Prefer structured payload error, then Error.message, then default
    const payloadMsg = error?.payload?.error || error?.payload?.message;
    const errMsg = error?.message;
    const status = error?.status;
    let msg = payloadMsg || errMsg || defaultMessage;

    // Add a gentle hint on throttling/maintenance
    if (status === 429) {
      msg = `${msg} Please wait a moment and try again.`;
    } else if (status === 503) {
      msg = `${msg} Service is temporarily unavailable.`;
    }

    console.error('[UIUtils.showApiError]', { status, error });
    UIUtils.showAlert(msg, 'error', alertElementId);
  }

  /**
   * Hide alert message
   * @param {string} alertElementId - ID of the alert element
   */
  static hideAlert(alertElementId = 'alert') {
    const alertElement = document.getElementById(alertElementId);
    if (alertElement) {
      alertElement.classList.remove('show');
    }
  }

  /**
   * Set loading state for UI elements
   * @param {boolean} isLoading - Whether to show loading state
   * @param {Object} options - Loading options
   */
  static setLoadingState(isLoading, options = {}) {
    const {
      loadingElementId = 'loading',
      buttonSelector = '.form-submit-button',
      loadingClass = 'loading'
    } = options;

    const loadingElement = document.getElementById(loadingElementId);
    const submitButton = document.querySelector(buttonSelector);

    if (loadingElement) {
      loadingElement.classList.toggle('show', isLoading);
    }

    if (submitButton) {
      submitButton.disabled = isLoading;
      submitButton.classList.toggle(loadingClass, isLoading);
    }
  }

  /**
   * Generic form field dirty state management
   * @param {HTMLElement} element - Form element
   * @param {Object} state - State management object
   */
  static markFieldDirty(element, state) {
    const fieldName = element.name || element.id || 'unknown';
    const currentValue = element.value;
    const initialValue = state.getInitialFieldValue ? state.getInitialFieldValue(fieldName) : undefined;

    // Compare current value to initial value
    const isDifferent = initialValue !== undefined && currentValue !== initialValue;

    if (isDifferent) {
      element.classList.add('dirty');
      state.setFormDirty && state.setFormDirty(fieldName, true);
    } else {
      element.classList.remove('dirty');
      state.setFormDirty && state.setFormDirty(fieldName, false);
    }

    // Update save button visibility if method exists
    state.updateSaveButtonVisibility && state.updateSaveButtonVisibility();
  }

  /**
   * Handle Enter key press in form fields
   * @param {Event} event - Keyboard event
   * @param {HTMLElement} element - Form element
   */
  static handleEnterKey(event, element) {
    if (event.key === 'Enter') {
      event.preventDefault();
      element.blur(); // Trigger onchange
    }
  }

  /**
   * Clear all dirty indicators and reset state
   * @param {Object} state - State management object
   * @param {string} fieldSelector - CSS selector for form fields
   */
  static clearAllDirtyIndicators(state, fieldSelector = '.form-input, .form-select, .form-textarea') {
    // Remove dirty classes from all fields
    const dirtyFields = document.querySelectorAll(`${fieldSelector}.dirty`);
    dirtyFields.forEach(field => {
      field.classList.remove('dirty');
    });

    // Remove dirty classes from containers
    const dirtyContainers = document.querySelectorAll('.form-chips-container.dirty, .form-field-label.dirty');
    dirtyContainers.forEach(container => {
      container.classList.remove('dirty');
    });

    // Update initial values to current values since save was successful
    const allFields = document.querySelectorAll(fieldSelector);
    allFields.forEach(field => {
      const fieldName = field.name || field.id || 'unknown';
      if (state.setInitialFieldValue) {
        state.setInitialFieldValue(fieldName, field.value);
      }
    });

    // Clear dirty state
    if (state.clearDirtyFields) {
      state.clearDirtyFields();
    }
  }
}

/**
 * Data processing utilities
 */
class DataUtils {
  /**
   * Safely get nested object property
   * @param {Object} obj - Object to query
   * @param {string} path - Dot-notation path (e.g., 'fields.Name')
   * @param {*} defaultValue - Default value if path doesn't exist
   * @returns {*} Property value or default
   */
  static getNestedProperty(obj, path, defaultValue = undefined) {
    return path.split('.').reduce((current, key) => {
      return current && current[key] !== undefined ? current[key] : defaultValue;
    }, obj);
  }

  /**
   * Format field name for display
   * @param {string} fieldName - Raw field name
   * @returns {string} Formatted field name
   */
  static formatFieldName(fieldName) {
    return fieldName
      .replace(/([A-Z])/g, ' $1') // Add space before capital letters
      .replace(/^./, str => str.toUpperCase()) // Capitalize first letter
      .trim();
  }

  /**
   * Validate required fields
   * @param {Object} data - Data object to validate
   * @param {Array<string>} requiredFields - Array of required field paths
   * @returns {Array<string>} Array of missing field names
   */
  static validateRequiredFields(data, requiredFields) {
    return requiredFields.filter(field => {
      const value = this.getNestedProperty(data, field);
      return value === undefined || value === null || value === '';
    });
  }

  /**
   * Sort array of objects by a property
   * @param {Array} array - Array to sort
   * @param {string} property - Property path to sort by
   * @param {boolean} ascending - Sort direction
   * @returns {Array} Sorted array
   */
  static sortByProperty(array, property, ascending = true) {
    return [...array].sort((a, b) => {
      const valueA = this.getNestedProperty(a, property, '');
      const valueB = this.getNestedProperty(b, property, '');
      
      const comparison = String(valueA).toLowerCase().localeCompare(String(valueB).toLowerCase());
      return ascending ? comparison : -comparison;
    });
  }
}

// Make utilities available globally for backward compatibility
window.AirtableUtils = AirtableUtils;
window.UIUtils = UIUtils;
window.DataUtils = DataUtils;

// Create a default instance for convenience
window.airtableAPI = new AirtableUtils();

console.log('Airtable utilities loaded');
