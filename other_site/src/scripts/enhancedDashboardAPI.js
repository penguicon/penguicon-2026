/**
 * Enhanced Dashboard API with improved error handling and caching
 */

class EnhancedDashboardAPI {
  constructor() {
    this.cache = new Map();
    this.requestInterceptors = [];
    this.responseInterceptors = [];
    this.baseConfig = {
      timeout: 30000,
      retries: 3,
      retryDelay: 1000
    };
  }

  /**
   * Add request interceptor
   * @param {Function} interceptor - Request interceptor function
   */
  addRequestInterceptor(interceptor) {
    this.requestInterceptors.push(interceptor);
  }

  /**
   * Add response interceptor
   * @param {Function} interceptor - Response interceptor function
   */
  addResponseInterceptor(interceptor) {
    this.responseInterceptors.push(interceptor);
  }

  /**
   * Base request method with enhanced error handling
   * @private
   */
  async makeRequest(url, options = {}) {
    const config = { ...this.baseConfig, ...options };
    
    // Apply request interceptors
    let requestOptions = options;
    for (const interceptor of this.requestInterceptors) {
      requestOptions = await interceptor(requestOptions);
    }

    // Check cache for GET requests
    if (!requestOptions.method || requestOptions.method === 'GET') {
      const cached = this.getFromCache(url, config.cacheTime);
      if (cached) {
        return cached;
      }
    }

    let lastError;
    
    // Retry logic
    for (let attempt = 1; attempt <= config.retries; attempt++) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), config.timeout);

        const response = await fetch(url, {
          ...requestOptions,
          signal: controller.signal
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

        let data = await response.json();

        // Apply response interceptors
        for (const interceptor of this.responseInterceptors) {
          data = await interceptor(data, response);
        }

        // Cache successful GET requests
        if (!requestOptions.method || requestOptions.method === 'GET') {
          this.setCache(url, data, config.cacheTime);
        }

        return data;

      } catch (error) {
        lastError = error;
        
        if (attempt < config.retries && this.shouldRetry(error)) {
          await this.delay(config.retryDelay * attempt);
          continue;
        }
        
        break;
      }
    }

    throw this.enhanceError(lastError, url, options);
  }

  /**
   * Enhanced error with additional context
   * @private
   */
  enhanceError(error, url, options) {
    const enhancedError = new Error(error.message);
    enhancedError.name = 'DashboardAPIError';
    enhancedError.originalError = error;
    enhancedError.url = url;
    enhancedError.options = options;
    enhancedError.timestamp = new Date().toISOString();
    
    // Classify error type
    if (error.name === 'AbortError') {
      enhancedError.type = 'timeout';
    } else if (error.message.includes('NetworkError') || !navigator.onLine) {
      enhancedError.type = 'network';
    } else if (error.message.includes('HTTP 4')) {
      enhancedError.type = 'client';
    } else if (error.message.includes('HTTP 5')) {
      enhancedError.type = 'server';
    } else {
      enhancedError.type = 'unknown';
    }

    return enhancedError;
  }

  /**
   * Determine if error should trigger retry
   * @private
   */
  shouldRetry(error) {
    // Retry on network errors and 5xx server errors
    return error.name === 'AbortError' || 
           error.message.includes('NetworkError') ||
           error.message.includes('HTTP 5') ||
           !navigator.onLine;
  }

  /**
   * Delay utility for retries
   * @private
   */
  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Cache management
   * @private
   */
  getFromCache(key, maxAge = 5 * 60 * 1000) { // 5 minutes default
    const cached = this.cache.get(key);
    if (cached && Date.now() - cached.timestamp < maxAge) {
      return cached.data;
    }
    return null;
  }

  setCache(key, data, maxAge) {
    if (maxAge && maxAge > 0) {
      this.cache.set(key, {
        data,
        timestamp: Date.now()
      });
    }
  }

  clearCache() {
    this.cache.clear();
  }

  // Enhanced API methods using the base request method

  /**
   * Fetch attendee data with caching
   */
  async getAttendee(accessKey, options = {}) {
    const url = `/.netlify/functions/getAttendee?accessKey=${accessKey}`;
    return this.makeRequest(url, {
      cacheTime: 2 * 60 * 1000, // 2 minutes
      ...options
    });
  }

  /**
   * Fetch schema with long-term caching
   */
  async getSchema(options = {}) {
    const url = '/.netlify/functions/getSchema';
    return this.makeRequest(url, {
      cacheTime: 10 * 60 * 1000, // 10 minutes
      ...options
    });
  }

  /**
   * Update attendee with a minimal patch (Option A: method now expects a patch object)
   * Pass only changed fields; removed fields should be set to null by caller if you intend to clear them.
   * If patch is empty, the request is skipped and a skipped response is returned.
   */
  async updateAttendee(accessKey, patch, options = {}) {
    const { personUpdates, ...requestOptions } = options;
    const url = '/.netlify/functions/updateAttendee';
    
    // Clear related cache entries
    this.cache.delete(`/.netlify/functions/getAttendee?accessKey=${accessKey}`);

    // Defensive guards
    if (!patch || typeof patch !== 'object') {
      throw new Error('updateAttendee requires a patch object');
    }

    // Skip network if no changes
    if (Object.keys(patch).length === 0) {
      return { skipped: true, reason: 'empty patch', accessKey };
    }
    
    const bodyPayload = { accessKey, patch, formData: patch };
    if (personUpdates && Object.keys(personUpdates).length > 0) {
      bodyPayload.personUpdates = personUpdates;
    }

    return this.makeRequest(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      // Provide both patch and formData for backward compatibility on server side
      body: JSON.stringify(bodyPayload),
      retries: 2, // Fewer retries for mutations
      ...requestOptions
    });
  }

  /**
   * Batch operations with transaction-like behavior
   */
  async executeBatch(operations) {
    const results = [];
    const rollbackOperations = [];

    try {
      for (const operation of operations) {
        const result = await this[operation.method](...operation.args);
        results.push({ operation, result, success: true });
        
        // Store rollback information if provided
        if (operation.rollback) {
          rollbackOperations.push(operation.rollback);
        }
      }
      
      return { success: true, results };
      
    } catch (error) {
      // Attempt rollback
      console.warn('Batch operation failed, attempting rollback...');
      
      for (const rollback of rollbackOperations.reverse()) {
        try {
          await this[rollback.method](...rollback.args);
        } catch (rollbackError) {
          console.error('Rollback failed:', rollbackError);
        }
      }
      
      return { 
        success: false, 
        error, 
        partialResults: results,
        rollbackAttempted: rollbackOperations.length > 0
      };
    }
  }
}

// Create singleton instance
const enhancedAPI = new EnhancedDashboardAPI();

// Add default interceptors
enhancedAPI.addRequestInterceptor(async (options) => {
  if (typeof Debug !== 'undefined' && Debug.isEnabled()) {
    Debug.log('API', 'Request', options);
  }
  return options;
});

enhancedAPI.addResponseInterceptor(async (data, response) => {
  if (typeof Debug !== 'undefined' && Debug.isEnabled()) {
    Debug.log('API', 'Response', { data, status: response.status });
  }
  return data;
});

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = enhancedAPI;
} else {
  window.EnhancedDashboardAPI = enhancedAPI;
}
