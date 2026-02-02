/**
 * Dashboard Loading Manager
 * Centralized management of loading states and UI feedback
 */

class DashboardLoadingManager {
  constructor(ui, state) {
    this.ui = ui;
    this.state = state;
    this.loadingOperations = new Map();
  }

  /**
   * Start a loading operation
   * @param {string} operation - Operation name
   * @param {string} message - Loading message
   * @param {Object} options - Loading options
   */
  startLoading(operation, message, options = {}) {
    const {
      type = 'inline', // 'inline', 'button', 'field'
      target = null,
      showSpinner = true
    } = options;

    // Store operation details
    this.loadingOperations.set(operation, {
      message,
      type,
      target,
      startTime: Date.now()
    });

    // Update centralized state
    this.state.setLoading(operation, true, { message, type, target });

    // Show appropriate UI loading state
    switch (type) {
      case 'inline':
        this.ui.showLoading(message, operation, 'inline');
        break;
      case 'button':
        this.ui.showButtonLoading(operation);
        break;
      case 'field':
        if (target) {
          this.ui.showFieldLoading(target);
        }
        break;
      case 'form':
        this.ui.showFormLoading(message);
        break;
    }
  }

  /**
   * Stop a loading operation
   * @param {string} operation - Operation name
   */
  stopLoading(operation) {
    const operationData = this.loadingOperations.get(operation);
    
    if (operationData) {
      const duration = Date.now() - operationData.startTime;

      // Hide appropriate UI loading state
      switch (operationData.type) {
        case 'inline':
          this.ui.hideLoading(operation, 'inline');
          break;
        case 'button':
          this.ui.hideButtonLoading(operation);
          break;
        case 'field':
          if (operationData.target) {
            this.ui.hideFieldLoading(operationData.target);
          }
          break;
        case 'form':
          this.ui.hideFormLoading();
          break;
      }

      // Clean up
      this.loadingOperations.delete(operation);
    }

    // Update centralized state
    this.state.setLoading(operation, false);
  }

  /**
   * Stop all loading operations
   */
  stopAllLoading() {
    const operations = Array.from(this.loadingOperations.keys());
    operations.forEach(operation => this.stopLoading(operation));
  }

  /**
   * Check if any operation is loading
   * @returns {boolean}
   */
  isAnyLoading() {
    return this.loadingOperations.size > 0;
  }

  /**
   * Get current loading operations
   * @returns {string[]}
   */
  getCurrentOperations() {
    return Array.from(this.loadingOperations.keys());
  }

  /**
   * Create a loading wrapper for async operations
   * @param {string} operation - Operation name
   * @param {string} message - Loading message
   * @param {Function} asyncFn - Async function to wrap
   * @param {Object} options - Loading options
   * @returns {Promise<any>}
   */
  async withLoading(operation, message, asyncFn, options = {}) {
    try {
      this.startLoading(operation, message, options);
      const result = await asyncFn();
      return result;
    } finally {
      this.stopLoading(operation);
    }
  }

  /**
   * Create a sequence of loading operations
   * @param {Array} operations - Array of {operation, message, asyncFn, options}
   * @returns {Promise<Array>}
   */
  async sequentialLoading(operations) {
    const results = [];
    
    for (const { operation, message, asyncFn, options = {} } of operations) {
      try {
        const result = await this.withLoading(operation, message, asyncFn, options);
        results.push({ operation, result, success: true });
      } catch (error) {
        results.push({ operation, error, success: false });
        
        // Stop if this is a critical operation
        if (options.critical) {
          break;
        }
      }
    }
    
    return results;
  }

  /**
   * Create parallel loading operations with progress tracking
   * @param {Array} operations - Array of {operation, message, asyncFn, options}
   * @returns {Promise<Array>}
   */
  async parallelLoading(operations) {
    // Start all operations
    const promises = operations.map(({ operation, message, asyncFn, options = {} }) => {
      this.startLoading(operation, message, options);
      
      return asyncFn()
        .then(result => ({ operation, result, success: true }))
        .catch(error => ({ operation, error, success: false }))
        .finally(() => this.stopLoading(operation));
    });

    // Wait for all to complete
    return await Promise.all(promises);
  }

  /**
   * Show progress for multi-step operations
   * @param {string} operation - Operation name
   * @param {number} current - Current step
   * @param {number} total - Total steps
   * @param {string} message - Step message
   */
  updateProgress(operation, current, total, message) {
    const progressMessage = `${message} (${current}/${total})`;
    const operationData = this.loadingOperations.get(operation);
    
    if (operationData) {
      operationData.message = progressMessage;
      
      // Update UI based on type
      if (operationData.type === 'inline') {
        this.ui.showLoading(progressMessage, operation, 'inline');
      }
    }
  }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = DashboardLoadingManager;
} else {
  window.DashboardLoadingManager = DashboardLoadingManager;
}
