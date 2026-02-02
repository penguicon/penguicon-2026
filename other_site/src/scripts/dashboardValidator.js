/**
 * Dashboard Validation Module
 * Handles form validation and data sanitization
 */

class DashboardValidator {
  /**
   * Validate access key format
   * @param {string} accessKey - The access key to validate
   * @returns {Object} Validation result with isValid boolean and message
   */
  static validateAccessKey(accessKey) {
    if (!accessKey || typeof accessKey !== 'string') {
      return {
        isValid: false,
        message: 'Access key is required'
      };
    }

    const trimmedKey = accessKey.trim();
    
    if (trimmedKey.length !== 8) {
      return {
        isValid: false,
        message: 'Access key must be exactly 8 characters'
      };
    }

    // Only allow alphanumeric characters
    if (!/^[a-zA-Z0-9]+$/.test(trimmedKey)) {
      return {
        isValid: false,
        message: 'Access key can only contain letters and numbers'
      };
    }

    return {
      isValid: true,
      value: trimmedKey
    };
  }

  /**
   * Validate email format
   * @param {string} email - The email to validate
   * @returns {Object} Validation result
   */
  static validateEmail(email) {
    if (!email || typeof email !== 'string') {
      return {
        isValid: false,
        message: 'Email is required'
      };
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const trimmedEmail = email.trim();

    if (!emailRegex.test(trimmedEmail)) {
      return {
        isValid: false,
        message: 'Please enter a valid email address'
      };
    }

    return {
      isValid: true,
      value: trimmedEmail
    };
  }

  /**
   * Validate text field
   * @param {string} value - The text value to validate
   * @param {Object} options - Validation options
   * @returns {Object} Validation result
   */
  static validateTextField(value, options = {}) {
    const {
      required = false,
      minLength = 0,
      maxLength = Infinity,
      fieldName = 'Field'
    } = options;

    if (!value || typeof value !== 'string') {
      if (required) {
        return {
          isValid: false,
          message: `${fieldName} is required`
        };
      }
      return { isValid: true, value: '' };
    }

    const trimmedValue = value.trim();

    if (required && trimmedValue.length === 0) {
      return {
        isValid: false,
        message: `${fieldName} is required`
      };
    }

    if (trimmedValue.length < minLength) {
      return {
        isValid: false,
        message: `${fieldName} must be at least ${minLength} characters`
      };
    }

    if (trimmedValue.length > maxLength) {
      return {
        isValid: false,
        message: `${fieldName} must be no more than ${maxLength} characters`
      };
    }

    return {
      isValid: true,
      value: trimmedValue
    };
  }

  /**
   * Validate number field
   * @param {string|number} value - The number value to validate
   * @param {Object} options - Validation options
   * @returns {Object} Validation result
   */
  static validateNumberField(value, options = {}) {
    const {
      required = false,
      min = -Infinity,
      max = Infinity,
      integer = false,
      fieldName = 'Field'
    } = options;

    if (value === null || value === undefined || value === '') {
      if (required) {
        return {
          isValid: false,
          message: `${fieldName} is required`
        };
      }
      return { isValid: true, value: null };
    }

    const numValue = Number(value);

    if (isNaN(numValue)) {
      return {
        isValid: false,
        message: `${fieldName} must be a valid number`
      };
    }

    if (integer && !Number.isInteger(numValue)) {
      return {
        isValid: false,
        message: `${fieldName} must be a whole number`
      };
    }

    if (numValue < min) {
      return {
        isValid: false,
        message: `${fieldName} must be at least ${min}`
      };
    }

    if (numValue > max) {
      return {
        isValid: false,
        message: `${fieldName} must be no more than ${max}`
      };
    }

    return {
      isValid: true,
      value: numValue
    };
  }

  /**
   * Validate datetime field
   * @param {string} value - The datetime value to validate
   * @param {Object} options - Validation options
   * @returns {Object} Validation result
   */
  static validateDateTimeField(value, options = {}) {
    const {
      required = false,
      fieldName = 'Field'
    } = options;

    if (!value || typeof value !== 'string') {
      if (required) {
        return {
          isValid: false,
          message: `${fieldName} is required`
        };
      }
      return { isValid: true, value: null };
    }

    const date = new Date(value);

    if (isNaN(date.getTime())) {
      return {
        isValid: false,
        message: `${fieldName} must be a valid date and time`
      };
    }

    return {
      isValid: true,
      value: date.toISOString()
    };
  }

  /**
   * Validate duration field (in minutes)
   * @param {string|number} value - The duration value to validate
   * @param {Object} options - Validation options
   * @returns {Object} Validation result
   */
  static validateDurationField(value, options = {}) {
    const result = this.validateNumberField(value, {
      ...options,
      min: 0,
      integer: true,
      fieldName: options.fieldName || 'Duration'
    });

    if (result.isValid && result.value !== null) {
      // Convert minutes to seconds for storage
      result.value = result.value * 60;
    }

    return result;
  }

  /**
   * Sanitize form data before submission
   * @param {Object} formData - The form data to sanitize
   * @returns {Object} Sanitized form data
   */
  static sanitizeFormData(formData) {
    const sanitized = {};

    for (const [key, value] of Object.entries(formData)) {
      if (value === null || value === undefined) {
        continue;
      }

      if (typeof value === 'string') {
        const trimmed = value.trim();
        if (trimmed.length > 0) {
          sanitized[key] = trimmed;
        }
      } else {
        sanitized[key] = value;
      }
    }

    return sanitized;
  }

  /**
   * Validate entire form data
   * @param {Object} formData - The form data to validate
   * @param {Object} schema - The schema to validate against
   * @returns {Object} Validation result with errors array
   */
  static validateFormData(formData, schema) {
    const errors = [];
    const validatedData = {};

    for (const [fieldId, fieldValue] of Object.entries(formData)) {
      // Special case: preserve multiRecordUpdates
      if (fieldId === 'multiRecordUpdates') {
        validatedData[fieldId] = fieldValue;
        continue;
      }
      
      const field = schema.fields?.find(f => f.id === fieldId);
      
      if (!field) {
        continue; // Skip unknown fields
      }

      let validationResult;

      switch (field.type) {
        case 'email':
          validationResult = this.validateEmail(fieldValue);
          break;
        case 'multilineText':
        case 'singleLineText':
          validationResult = this.validateTextField(fieldValue, {
            required: field.options?.required,
            fieldName: field.name
          });
          break;
        case 'number':
          validationResult = this.validateNumberField(fieldValue, {
            required: field.options?.required,
            fieldName: field.name
          });
          break;
        case 'dateTime':
          validationResult = this.validateDateTimeField(fieldValue, {
            required: field.options?.required,
            fieldName: field.name
          });
          break;
        default:
          validationResult = { isValid: true, value: fieldValue };
      }

      if (validationResult.isValid) {
        if (validationResult.value !== null && validationResult.value !== undefined) {
          validatedData[fieldId] = validationResult.value;
        }
      } else {
        errors.push({
          field: field.name,
          fieldId: fieldId,
          message: validationResult.message
        });
      }
    }

    return {
      isValid: errors.length === 0,
      errors: errors,
      data: validatedData
    };
  }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = DashboardValidator;
} else {
  window.DashboardValidator = DashboardValidator;
}
