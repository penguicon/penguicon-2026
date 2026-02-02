/**
 * Dashboard Configuration
 * Centralized configuration for field rules and business logic
 */

class DashboardConfig {
  constructor() {
    this.fieldRules = new Map();
    this.validationRules = new Map();
    this.uiConfig = new Map();
    
    this.initializeDefaultRules();
  }

  /**
   * Initialize default field and validation rules
   * @private
   */
  initializeDefaultRules() {
    // Field visibility and behavior rules
    this.setFieldRule('Email', {
      readonly: true,
      reason: 'Email cannot be changed after registration'
    });

    this.setFieldRule('Registration Status', {
      readonly: true,
      reason: 'Registration status is managed by administrators'
    });

    this.setFieldRule('Access key', {
      skip: true,
      reason: 'Access key is for authentication only'
    });

    // Field types that should be skipped
    this.setFieldRule('formula', {
      skip: true,
      reason: 'Formula fields are computed automatically'
    });

    this.setFieldRule('lookup', {
      skip: true,
      reason: 'Lookup fields are populated from linked records'
    });

    this.setFieldRule('rollup', {
      skip: true,
      reason: 'Rollup fields are computed from linked records'
    });

    // Special field handling
    this.setFieldRule('Volunteer shifts', {
      type: 'volunteer-shifts',
      loadAll: true,
      allowAssignment: true
    });

    this.setFieldRule('Sessions', {
      type: 'multi-record',
      createDetailedForm: true
    });

    this.setFieldRule('Applications', {
      type: 'multi-record',
      createDetailedForm: true
    });

    // Validation rules
    this.setValidationRule('accessKey', {
      required: true,
      length: 8,
      pattern: /^[a-zA-Z0-9]+$/,
      message: 'Access key must be 8 alphanumeric characters'
    });

    this.setValidationRule('email', {
      required: true,
      pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
      message: 'Please enter a valid email address'
    });

    // UI Configuration
    this.setUIConfig('loadingTimeout', 30000); // 30 seconds
    this.setUIConfig('alertDuration', 3000); // 3 seconds
    this.setUIConfig('retryAttempts', 3);
    this.setUIConfig('retryDelay', 1000);
  }

  /**
   * Set a field rule
   * @param {string} fieldName - Field name or type
   * @param {Object} rule - Rule configuration
   */
  setFieldRule(fieldName, rule) {
    this.fieldRules.set(fieldName, rule);
  }

  /**
   * Get field rule
   * @param {string} fieldName - Field name or type
   * @returns {Object|null} Rule configuration
   */
  getFieldRule(fieldName) {
    return this.fieldRules.get(fieldName) || null;
  }

  /**
   * Check if field should be readonly
   * @param {Object} field - Field schema
   * @returns {boolean}
   */
  isReadonly(field) {
    const rule = this.getFieldRule(field.name) || this.getFieldRule(field.type);
    return rule?.readonly || false;
  }

  /**
   * Check if field should be skipped
   * @param {Object} field - Field schema
   * @returns {boolean}
   */
  shouldSkip(field) {
    const rule = this.getFieldRule(field.name) || this.getFieldRule(field.type);
    return rule?.skip || false;
  }

  /**
   * Get field type for rendering
   * @param {Object} field - Field schema
   * @returns {string}
   */
  getFieldType(field) {
    const rule = this.getFieldRule(field.name);
    if (rule?.type) {
      return rule.type;
    }

    // Default type mapping
    if (field.type === 'multipleRecordLinks') {
      if (field.name === 'Volunteer shifts') return 'volunteer-shifts';
      if (field.name === 'Sessions' || field.name === 'Applications') return 'multi-record';
      return 'linked-record';
    }

    return 'basic';
  }

  /**
   * Set validation rule
   * @param {string} ruleName - Rule name
   * @param {Object} rule - Validation rule
   */
  setValidationRule(ruleName, rule) {
    this.validationRules.set(ruleName, rule);
  }

  /**
   * Get validation rule
   * @param {string} ruleName - Rule name
   * @returns {Object|null} Validation rule
   */
  getValidationRule(ruleName) {
    return this.validationRules.get(ruleName) || null;
  }

  /**
   * Set UI configuration
   * @param {string} key - Configuration key
   * @param {*} value - Configuration value
   */
  setUIConfig(key, value) {
    this.uiConfig.set(key, value);
  }

  /**
   * Get UI configuration
   * @param {string} key - Configuration key
   * @returns {*} Configuration value
   */
  getUIConfig(key) {
    return this.uiConfig.get(key);
  }

  /**
   * Get field display configuration
   * @param {Object} field - Field schema
   * @returns {Object} Display configuration
   */
  getDisplayConfig(field) {
    const rule = this.getFieldRule(field.name);
    
    return {
      readonly: this.isReadonly(field),
      skip: this.shouldSkip(field),
      type: this.getFieldType(field),
      isCheckbox: field.type === 'checkbox',
      showTooltip: !!field.description,
      placeholder: this.getPlaceholder(field),
      ...rule
    };
  }

  /**
   * Get placeholder text for field
   * @param {Object} field - Field schema
   * @returns {string}
   */
  getPlaceholder(field) {
    const rule = this.getFieldRule(field.name);
    if (rule?.placeholder) {
      return rule.placeholder;
    }

    // Default placeholders
    switch (field.type) {
      case 'email':
        return 'Enter your email address';
      case 'multilineText':
        return 'Enter your text here...';
      case 'singleSelect':
        return 'Select an option';
      case 'multipleSelects':
        return 'Select options';
      case 'dateTime':
        return 'Select date and time';
      default:
        return `Enter ${field.name.toLowerCase()}`;
    }
  }

  /**
   * Get error messages for operation types
   * @param {string} operation - Operation name
   * @returns {Object} Error messages
   */
  getErrorMessages(operation) {
    const messages = {
      fetchAttendee: {
        default: 'Failed to load your information. Please check your access key.',
        network: 'Network error loading your information. Please check your connection.',
        auth: 'Invalid access key. Please try again.'
      },
      updateAttendee: {
        default: 'Failed to save your changes. Please try again.',
        network: 'Network error saving changes. Please check your connection.',
        validation: 'Please correct the highlighted fields and try again.'
      },
      fetchSchema: {
        default: 'Failed to load form configuration. Please refresh the page.',
        network: 'Network error loading form. Please check your connection.'
      },
      loadLinkedRecords: {
        default: 'Failed to load related information.',
        network: 'Network error loading records. Please check your connection.'
      }
    };

    return messages[operation] || {
      default: `An error occurred during ${operation}. Please try again.`
    };
  }

  /**
   * Get retry configuration for operations
   * @param {string} operation - Operation name
   * @returns {Object} Retry configuration
   */
  getRetryConfig(operation) {
    const configs = {
      fetchSchema: {
        maxAttempts: 3,
        delayMs: 1000,
        backoffMultiplier: 2,
        shouldRetry: (error) => this.isNetworkError(error)
      },
      loadVolunteerShifts: {
        maxAttempts: 2,
        delayMs: 1000,
        shouldRetry: (error) => this.isNetworkError(error)
      },
      loadLinkedRecords: {
        maxAttempts: 2,
        delayMs: 500,
        shouldRetry: (error) => this.isNetworkError(error)
      }
    };

    return configs[operation] || {
      maxAttempts: 1,
      delayMs: 1000,
      shouldRetry: () => false
    };
  }

  /**
   * Check if error is network-related
   * @param {Error} error - Error object
   * @returns {boolean}
   */
  isNetworkError(error) {
    const networkErrors = ['fetch', 'network', 'timeout', 'offline', 'connection'];
    const message = error.message.toLowerCase();
    return networkErrors.some(keyword => message.includes(keyword));
  }
}

// Singleton instance
let configInstance = null;

// Singleton factory
const DashboardConfiguration = {
  getInstance() {
    if (!configInstance) {
      configInstance = new DashboardConfig();
    }
    return configInstance;
  }
};

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = DashboardConfiguration;
} else {
  window.DashboardConfiguration = DashboardConfiguration;
}
