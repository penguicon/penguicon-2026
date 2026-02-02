/**
 * Dashboard Error Boundaries
 * Centralized error handling for async operations
 */

class DashboardErrorBoundaries {
  constructor(state) {
    this.state = state;
    this.setupDefaultBoundaries();
  }

  /**
   * Setup default error boundaries for common operations
   */
  setupDefaultBoundaries() {
    // Default error boundary - basic error handling
    this.state.registerErrorBoundary('default', async (error, operation, state) => {
      console.error(`Default error boundary caught error in "${operation}":`, error);
      
      // Show user-friendly error message
      const userMessage = this.getUserFriendlyMessage(error, operation);
      
      // Emit error event for UI components to handle
      window.dispatchEvent(new CustomEvent('dashboardError', {
        detail: { error, operation, userMessage }
      }));
    });

    // Authentication error boundary
    this.state.registerErrorBoundary('auth', async (error, operation, state) => {
      console.error(`Authentication error in "${operation}":`, error);
      
      // Handle authentication-specific errors
      if (this.isAuthError(error)) {
        // Clear auth state
        state.set('accessKey', null);
        state.set('currentAttendeeId', null);
        state.set('attendeeData', null);
        state.setView('login');
        
        // Show authentication error
        window.dispatchEvent(new CustomEvent('dashboardError', {
          detail: { error, operation, userMessage: 'Authentication failed. Please check your access key.' }
        }));
      } else {
        // Fallback to default boundary
        const defaultBoundary = this.state.errorBoundaries.get('default');
        if (defaultBoundary) {
          await defaultBoundary(error, operation, state);
        }
      }
    });

    // Network error boundary
    this.state.registerErrorBoundary('network', async (error, operation, state) => {
      console.error(`Network error in "${operation}":`, error);
      
      if (this.isNetworkError(error)) {
        // Check if we're offline
        const isOffline = !navigator.onLine;
        const userMessage = isOffline 
          ? 'You appear to be offline. Please check your internet connection.'
          : 'Network error occurred. Please try again.';
        
        window.dispatchEvent(new CustomEvent('dashboardError', {
          detail: { error, operation, userMessage, isNetworkError: true, isOffline }
        }));
      } else {
        // Fallback to default boundary
        const defaultBoundary = this.state.errorBoundaries.get('default');
        if (defaultBoundary) {
          await defaultBoundary(error, operation, state);
        }
      }
    });

    // Data validation error boundary
    this.state.registerErrorBoundary('validation', async (error, operation, state) => {
      console.error(`Validation error in "${operation}":`, error);
      
      if (this.isValidationError(error)) {
        const userMessage = `Data validation failed: ${error.message}`;
        
        window.dispatchEvent(new CustomEvent('dashboardError', {
          detail: { error, operation, userMessage, isValidationError: true }
        }));
      } else {
        // Fallback to default boundary
        const defaultBoundary = this.state.errorBoundaries.get('default');
        if (defaultBoundary) {
          await defaultBoundary(error, operation, state);
        }
      }
    });

    // Critical error boundary - for system-level errors
    this.state.registerErrorBoundary('critical', async (error, operation, state) => {
      console.error(`CRITICAL ERROR in "${operation}":`, error);
      
      // Log critical error details
      this.logCriticalError(error, operation);
      
      // Set system in safe mode
      state.set('systemError', {
        error: error.message,
        operation,
        timestamp: new Date().toISOString()
      });
      
      window.dispatchEvent(new CustomEvent('dashboardCriticalError', {
        detail: { error, operation, userMessage: 'A critical error occurred. The system has been placed in safe mode.' }
      }));
    });
  }

  /**
   * Get user-friendly error message
   * @param {Error} error - The error object
   * @param {string} operation - The operation name
   * @returns {string} User-friendly message
   */
  getUserFriendlyMessage(error, operation) {
    // Map of operation-specific messages
    const operationMessages = {
      'fetchAttendee': 'Failed to load your information. Please check your access key.',
      'updateAttendee': 'Failed to save your changes. Please try again.',
      'fetchSchema': 'Failed to load form configuration. Please refresh the page.',
      'updateSession': 'Failed to update session information.',
      'updateApplication': 'Failed to update application information.',
      'updateVolunteerShift': 'Failed to update volunteer shift information.',
      'loadLinkedRecords': 'Failed to load related information.'
    };

    // Check for specific error types
    if (this.isNetworkError(error)) {
      return 'Network connection problem. Please check your internet connection and try again.';
    }
    
    if (this.isAuthError(error)) {
      return 'Authentication failed. Please verify your access key is correct.';
    }
    
    if (this.isValidationError(error)) {
      return `Invalid data: ${error.message}`;
    }
    
    if (this.isServerError(error)) {
      return 'Server error occurred. Please try again later.';
    }

    // Return operation-specific message or generic fallback
    return operationMessages[operation] || `An error occurred during ${operation}. Please try again.`;
  }

  /**
   * Check if error is authentication-related
   */
  isAuthError(error) {
    const authMessages = ['unauthorized', 'invalid access key', 'authentication failed', 'access denied'];
    const message = error.message.toLowerCase();
    return authMessages.some(msg => message.includes(msg)) || 
           (error.status >= 401 && error.status <= 403);
  }

  /**
   * Check if error is network-related
   */
  isNetworkError(error) {
    return error.name === 'NetworkError' ||
           error.message.includes('fetch') ||
           error.message.includes('network') ||
           !navigator.onLine ||
           (error.status >= 500 && error.status <= 599);
  }

  /**
   * Check if error is validation-related
   */
  isValidationError(error) {
    return error.name === 'ValidationError' ||
           error.message.includes('validation') ||
           error.message.includes('invalid') ||
           (error.status === 400);
  }

  /**
   * Check if error is server-related
   */
  isServerError(error) {
    return error.status >= 500 && error.status <= 599;
  }

  /**
   * Log critical error with detailed information
   */
  logCriticalError(error, operation) {
    const errorDetails = {
      message: error.message,
      stack: error.stack,
      operation,
      timestamp: new Date().toISOString(),
      userAgent: navigator.userAgent,
      url: window.location.href,
      state: this.state.getState()
    };

    // In a real application, this would send to error tracking service
    console.error('CRITICAL ERROR LOGGED:', errorDetails);
    
    // Store in localStorage for debugging
    try {
      const criticalErrors = JSON.parse(localStorage.getItem('dashboardCriticalErrors') || '[]');
      criticalErrors.push(errorDetails);
      
      // Keep only last 10 critical errors
      if (criticalErrors.length > 10) {
        criticalErrors.splice(0, criticalErrors.length - 10);
      }
      
      localStorage.setItem('dashboardCriticalErrors', JSON.stringify(criticalErrors));
    } catch (storageError) {
      console.error('Failed to store critical error:', storageError);
    }
  }

  /**
   * Create a wrapped async function with error boundary
   * @param {string} operation - Operation name
   * @param {Function} asyncFn - Async function to wrap
   * @param {string} boundaryName - Error boundary to use
   * @returns {Function} Wrapped function
   */
  wrapAsync(operation, asyncFn, boundaryName = 'default') {
    return async (...args) => {
      return await this.state.withErrorBoundary(operation, () => asyncFn(...args), boundaryName);
    };
  }

  /**
   * Create a wrapped async function with retry logic
   * @param {string} operation - Operation name
   * @param {Function} asyncFn - Async function to wrap
   * @param {Object} options - Retry options
   * @returns {Function} Wrapped function
   */
  wrapAsyncWithRetry(operation, asyncFn, options = {}) {
    return async (...args) => {
      return await this.state.withRetry(operation, () => asyncFn(...args), options);
    };
  }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = DashboardErrorBoundaries;
} else {
  window.DashboardErrorBoundaries = DashboardErrorBoundaries;
}
