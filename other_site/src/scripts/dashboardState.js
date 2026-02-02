/**
 * Dashboard State Management Module
 * Centralized state management for the dashboard application
 */

class DashboardStateClass {
  constructor() {
    this.state = {
      // Authentication & User Data
      currentAttendeeId: null,
      accessKey: null,
      attendeeData: null,
      
      // Schema & Configuration
      schema: null,
      
      // UI State
      currentView: 'login', // 'login' | 'dashboard'
      isDashboardReady: false,
      
      // Loading states
      loadingStates: {},
      
      // Error tracking
      errors: {},
      lastError: null,
      
      // Form state
      formState: {
        dirtyFields: {},
        volunteerShiftsInitialState: null,
        initialFieldValues: {} // Store original field values for comparison
      },
      
      // UI preferences
      uiState: {
        currentView: 'login'
      }
    };
    
    // Subscribers for state changes
    this.subscribers = {};
    
    // Error boundaries registry
    this.errorBoundaries = new Map();
  }

  /**
   * Get the current state
   * @returns {Object} The current state
   */
  getState() {
    return { ...this.state };
  }

  /**
   * Get a specific state value
   * @param {string} key - The state key to retrieve
   * @returns {*} The state value
   */
  get(key) {
    return this.state[key];
  }

  /**
   * Set a state value
   * @param {string} key - The state key to set
   * @param {*} value - The value to set
   */
  set(key, value) {
    const oldValue = this.state[key];
    this.state[key] = value;
    this.notifySubscribers(key, value, oldValue);
  }

  /**
   * Update a state value using a function
   * @param {string} key - The state key to update
   * @param {Function} updateFn - Function that takes current value and returns new value
   */
  update(key, updateFn) {
    const currentValue = this.state[key];
    const newValue = updateFn(currentValue);
    this.set(key, newValue);
  }

  /**
   * Subscribe to state changes
   * @param {Function} callback - Callback function (newState, key, value, oldValue) => void
   * @returns {Function} Unsubscribe function
   */
  subscribe(callback) {
    const id = Math.random().toString(36).substr(2, 9);
    this.subscribers[id] = callback;
    
    // Return unsubscribe function
    return () => {
      delete this.subscribers[id];
    };
  }

  /**
   * Notify all subscribers of state changes
   * @private
   */
  notifySubscribers(key, value, oldValue) {
    Object.values(this.subscribers).forEach(callback => {
      try {
        callback(this.getState(), key, value, oldValue);
      } catch (error) {
        console.error('Error in state subscriber:', error);
      }
    });
  }

  /**
   * Check if user is authenticated
   * @returns {boolean} True if authenticated
   */
  isAuthenticated() {
    return !!this.state.accessKey && !!this.state.currentAttendeeId;
  }

  /**
   * Check if dashboard is ready
   * @returns {boolean} True if dashboard is ready
   */
  isDashboardReady() {
    return !!(this.state.schema && this.state.attendeeData && this.state.isDashboardReady);
  }

  /**
   * Set loading state for a specific operation
   * @param {string} operation - The operation name
   * @param {boolean} isLoading - Loading state
   * @param {Object} options - Additional options
   */
  setLoading(operation, isLoading, options = {}) {
    const loadingStates = { ...this.state.loadingStates } || {};
    
    if (isLoading) {
      loadingStates[operation] = {
        isLoading: true,
        startTime: Date.now(),
        message: options.message || 'Loading...',
        type: options.type || 'default'
      };
    } else {
      delete loadingStates[operation];
    }
    
    this.set('loadingStates', loadingStates);
  }

  /**
   * Check if a specific operation is loading
   * @param {string} operation - The operation name
   * @returns {boolean} True if loading
   */
  isLoading(operation) {
    const loadingStates = this.state.loadingStates || {};
    return !!loadingStates[operation]?.isLoading;
  }

  /**
   * Get loading state details for an operation
   * @param {string} operation - The operation name
   * @returns {Object|null} Loading state details or null
   */
  getLoadingState(operation) {
    const loadingStates = this.state.loadingStates || {};
    return loadingStates[operation] || null;
  }

  /**
   * Check if any operation is loading
   * @returns {boolean} True if any operation is loading
   */
  isAnyLoading() {
    const loadingStates = this.state.loadingStates || {};
    return Object.keys(loadingStates).length > 0;
  }

  /**
   * Get all current loading operations
   * @returns {string[]} Array of operation names currently loading
   */
  getLoadingOperations() {
    const loadingStates = this.state.loadingStates || {};
    return Object.keys(loadingStates);
  }

  /**
   * Clear all loading states
   */
  clearAllLoading() {
    this.set('loadingStates', {});
  }

  /**
   * Set form dirty state for a field
   * @param {string} field - The field name
   * @param {boolean} isDirty - Dirty state
   */
  setFormDirty(field, isDirty) {
    const formState = { ...this.state.formState } || {};
    const dirtyFields = { ...formState.dirtyFields } || {};
    
    if (isDirty) {
      dirtyFields[field] = true;
    } else {
      delete dirtyFields[field];
    }
    
    formState.dirtyFields = dirtyFields;
    this.set('formState', formState);
  }

  /**
   * Check if a form field is dirty
   * @param {string} field - The field name
   * @returns {boolean} True if dirty
   */
  isFormDirty(field) {
    const formState = this.state.formState || {};
    const dirtyFields = formState.dirtyFields || {};
    return !!dirtyFields[field];
  }

  /**
   * Get the count of dirty fields
   * @returns {number} Number of dirty fields
   */
  getDirtyFieldsCount() {
    const formState = this.state.formState || {};
    const dirtyFields = formState.dirtyFields || {};
    return Object.keys(dirtyFields).length;
  }

  /**
   * Check if there are any dirty fields
   * @returns {boolean} True if there are dirty fields
   */
  hasDirtyFields() {
    return this.getDirtyFieldsCount() > 0;
  }

  /**
   * Update volunteer shifts initial state
   * @param {Set} shiftIds - Set of initial shift IDs
   */
  updateVolunteerShiftsInitialState(shiftIds) {
    const formState = { ...this.state.formState } || {};
    formState.volunteerShiftsInitialState = shiftIds;
    this.set('formState', formState);
  }

  /**
   * Get volunteer shifts initial state
   * @returns {Set|null} Set of initial shift IDs
   */
  getVolunteerShiftsInitialState() {
    const formState = this.state.formState || {};
    return formState.volunteerShiftsInitialState;
  }

  /**
   * Set initial value for a field
   * @param {string} fieldName - The field name
   * @param {*} value - The initial field value
   */
  setInitialFieldValue(fieldName, value) {
    const formState = { ...this.state.formState } || {};
    const initialValues = { ...formState.initialFieldValues } || {};
    initialValues[fieldName] = value;
    formState.initialFieldValues = initialValues;
    this.set('formState', formState);
  }

  /**
   * Get initial value for a field
   * @param {string} fieldName - The field name
   * @returns {*} The initial field value
   */
  getInitialFieldValue(fieldName) {
    const formState = this.state.formState || {};
    const initialValues = formState.initialFieldValues || {};
    return initialValues[fieldName];
  }

  /**
   * Set all initial field values at once
   * @param {Object} values - Object of field names to initial values
   */
  setAllInitialFieldValues(values) {
    const formState = { ...this.state.formState } || {};
    const existingValues = formState.initialFieldValues || {};
    formState.initialFieldValues = { ...existingValues, ...values };
    this.set('formState', formState);
  }

  /**
   * Clear all initial field values
   */
  clearAllInitialFieldValues() {
    const formState = { ...this.state.formState } || {};
    formState.initialFieldValues = {};
    this.set('formState', formState);
  }

  /**
   * Clear all state (logout)
   */
  clear() {
    const clearedState = {
      // Authentication & User Data
      currentAttendeeId: null,
      accessKey: null,
      attendeeData: null,
      
      // Schema & Configuration
      schema: null,
      
      // UI State
      currentView: 'login',
      isDashboardReady: false,
      
      // Loading states
      loadingStates: {},
      
      // Form state
      formState: {
        dirtyFields: {},
        volunteerShiftsInitialState: null
      },
      
      // UI preferences
      uiState: {
        currentView: 'login'
      }
    };
    
    // Update all state at once
    Object.keys(clearedState).forEach(key => {
      this.state[key] = clearedState[key];
    });
    
    // Notify subscribers of the clear
    this.notifySubscribers('*', clearedState, null);
  }

  /**
   * Switch view
   * @param {string} view - The view to switch to ('login' | 'dashboard')
   */
  setView(view) {
    this.set('currentView', view);
  }

  /**
   * Set error for a specific operation
   * @param {string} operation - The operation name
   * @param {Error|string} error - The error object or message
   * @param {Object} context - Additional error context
   */
  setError(operation, error, context = {}) {
    const errorObj = {
      message: error instanceof Error ? error.message : String(error),
      timestamp: new Date().toISOString(),
      operation,
      context,
      stack: error instanceof Error ? error.stack : null
    };
    
    const errors = { ...this.state.errors };
    errors[operation] = errorObj;
    
    this.set('errors', errors);
    this.set('lastError', errorObj);
    
    // Clear loading state for the failed operation
    this.setLoading(operation, false);
  }

  /**
   * Clear error for a specific operation
   * @param {string} operation - The operation name
   */
  clearError(operation) {
    const errors = { ...this.state.errors };
    delete errors[operation];
    this.set('errors', errors);
  }

  /**
   * Get error for a specific operation
   * @param {string} operation - The operation name
   * @returns {Object|null} The error object or null
   */
  getError(operation) {
    return this.state.errors[operation] || null;
  }

  /**
   * Check if an operation has an error
   * @param {string} operation - The operation name
   * @returns {boolean} True if operation has an error
   */
  hasError(operation) {
    return !!this.state.errors[operation];
  }

  /**
   * Clear all errors
   */
  clearAllErrors() {
    this.set('errors', {});
    this.set('lastError', null);
  }

  /**
   * Register an error boundary for async operations
   * @param {string} boundaryName - Name of the error boundary
   * @param {Function} errorHandler - Error handler function
   */
  registerErrorBoundary(boundaryName, errorHandler) {
    this.errorBoundaries.set(boundaryName, errorHandler);
  }

  /**
   * Execute an async operation with error boundary
   * @param {string} operation - Operation name
   * @param {Function} asyncFn - Async function to execute
   * @param {string} boundaryName - Error boundary to use (optional)
   * @returns {Promise<any>} The result of the async operation
   */
  async withErrorBoundary(operation, asyncFn, boundaryName = 'default') {
    try {
      // Clear previous error for this operation
      this.clearError(operation);
      
      // Set loading state
      this.setLoading(operation, true);
      
      // Execute the async operation
      const result = await asyncFn();
      
      // Clear loading state on success
      this.setLoading(operation, false);
      
      return result;
    } catch (error) {
      // Log error for debugging
      console.error(`Error in operation "${operation}":`, error);
      
      // Set error in state
      this.setError(operation, error, { boundaryName });
      
      // Execute error boundary handler if registered
      const errorHandler = this.errorBoundaries.get(boundaryName);
      if (errorHandler) {
        try {
          await errorHandler(error, operation, this);
        } catch (handlerError) {
          console.error(`Error boundary handler failed for "${boundaryName}":`, handlerError);
        }
      }
      
      // Re-throw the error for upstream handling
      throw error;
    }
  }

  /**
   * Create a retry wrapper for async operations
   * @param {string} operation - Operation name
   * @param {Function} asyncFn - Async function to execute
   * @param {Object} options - Retry options
   * @returns {Promise<any>} The result of the async operation
   */
  async withRetry(operation, asyncFn, options = {}) {
    const {
      maxAttempts = 3,
      delayMs = 1000,
      backoffMultiplier = 2,
      shouldRetry = () => true
    } = options;

    let lastError;
    
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await this.withErrorBoundary(operation, asyncFn);
      } catch (error) {
        lastError = error;
        
        // Don't retry on the last attempt
        if (attempt === maxAttempts) {
          break;
        }
        
        // Check if we should retry this error
        if (!shouldRetry(error, attempt)) {
          break;
        }
        
        // Wait before retrying with exponential backoff
        const delay = delayMs * Math.pow(backoffMultiplier, attempt - 1);
        await new Promise(resolve => setTimeout(resolve, delay));
        
        console.log(`Retrying operation "${operation}" (attempt ${attempt + 1}/${maxAttempts})`);
      }
    }
    
    throw lastError;
  }
}

// Singleton instance
let instance = null;

// Singleton factory
const DashboardState = {
  getInstance() {
    if (!instance) {
      instance = new DashboardStateClass();
    }
    return instance;
  }
};

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = DashboardState;
} else {
  window.DashboardState = DashboardState;
}
