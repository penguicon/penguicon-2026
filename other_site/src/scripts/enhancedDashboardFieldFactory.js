/**
 * Enhanced Dashboard Field Factory
 * Extensible field creation with plugin architecture
 */

class EnhancedDashboardFieldFactory {
  constructor(ui, state, errorBoundaries, api, domManager) {
    this.ui = ui;
    this.state = state;
    this.errorBoundaries = errorBoundaries;
    this.api = api;
    this.domManager = domManager;
    
    // Field type registry
    this.fieldTypes = new Map();
    this.fieldValidators = new Map();
    this.fieldProcessors = new Map();
    
    this.registerDefaultFieldTypes();
  }

  /**
   * Register a field type handler
   * @param {string} type - Field type name
   * @param {Object} config - Field type configuration
   */
  registerFieldType(type, config) {
    this.fieldTypes.set(type, {
      handler: config.handler,
      validator: config.validator,
      processor: config.processor,
      dependencies: config.dependencies || []
    });
  }

  /**
   * Create field with enhanced error handling and validation
   * @param {Object} field - Field schema
   * @param {Object} data - Form data
   * @param {HTMLElement} container - Container element
   */
  async createField(field, data, container) {
    const fieldConfig = this.analyzeField(field);
    
    if (fieldConfig.shouldSkip) {
      return null;
    }

    try {
      // Pre-validation
      const validationResult = await this.validateField(field, data);
      if (!validationResult.isValid) {
        console.warn(`Field validation failed for ${field.name}:`, validationResult.errors);
        return this.createErrorField(field, validationResult.errors, container);
      }

      // Get registered handler
      const fieldType = this.fieldTypes.get(fieldConfig.type);
      if (!fieldType) {
        throw new Error(`Unknown field type: ${fieldConfig.type}`);
      }

      // Load dependencies
      await this.loadFieldDependencies(fieldType.dependencies);

      // Create field
      const fieldElement = await fieldType.handler.call(this, field, data, container, fieldConfig);
      
      // Post-process field
      if (fieldType.processor) {
        await fieldType.processor.call(this, fieldElement, field, data);
      }

      return fieldElement;
      
    } catch (error) {
      console.error(`Error creating field ${field.name}:`, error);
      return this.createErrorField(field, [error.message], container);
    }
  }

  /**
   * Analyze field to determine type and configuration
   * @private
   */
  analyzeField(field) {
    return {
      type: this.determineFieldType(field),
      shouldSkip: this.shouldSkipField(field),
      isReadonly: this.isReadonlyField(field),
      isRequired: field.required || false,
      hasCustomValidation: this.hasCustomValidation(field),
      dependencies: this.getFieldDependencies(field)
    };
  }

  /**
   * Register default field types
   * @private
   */
  registerDefaultFieldTypes() {
    // Basic text field
    this.registerFieldType('text', {
      handler: this.createTextFieldHandler(),
      validator: this.createTextValidator(),
      processor: this.createTextProcessor()
    });

    // Multi-record field
    this.registerFieldType('multi-record', {
      handler: this.createMultiRecordHandler(),
      validator: this.createMultiRecordValidator(),
      dependencies: ['linked-records-api']
    });

    // Volunteer shifts field
    this.registerFieldType('volunteer-shifts', {
      handler: this.createVolunteerShiftsHandler(),
      validator: this.createVolunteerShiftsValidator(),
      dependencies: ['volunteer-api', 'time-utils']
    });

    // Checkbox field
    this.registerFieldType('checkbox', {
      handler: this.createCheckboxHandler(),
      validator: this.createCheckboxValidator()
    });

    // Select field
    this.registerFieldType('select', {
      handler: this.createSelectHandler(),
      validator: this.createSelectValidator()
    });
  }

  /**
   * Create text field handler
   * @private
   */
  createTextFieldHandler() {
    return async function(field, data, container, config) {
      const fieldContainer = this.ui.createFieldContainer(field, false);
      const input = this.ui.createInputElement(field, config.isReadonly);
      
      // Enhanced accessibility
      input.setAttribute('aria-describedby', `${field.id}-help`);
      input.setAttribute('data-field-type', 'text');
      
      // Add validation attributes
      if (config.isRequired) {
        input.setAttribute('required', '');
        input.setAttribute('aria-required', 'true');
      }

      fieldContainer.appendChild(input);
      container.appendChild(fieldContainer);
      
      // Populate value
      this.ui.populateFieldValue(input, field, data[field.name] || data[field.id]);
      
      return fieldContainer;
    };
  }

  /**
   * Create error field for failed field creation
   * @private
   */
  createErrorField(field, errors, container) {
    const errorContainer = document.createElement('div');
    errorContainer.className = 'form-field-error';
    errorContainer.innerHTML = `
      <div class="field-error-header">
        <strong>Error loading field: ${field.name}</strong>
      </div>
      <div class="field-error-details">
        ${errors.map(error => `<div class="error-item">${error}</div>`).join('')}
      </div>
    `;
    
    container.appendChild(errorContainer);
    return errorContainer;
  }

  /**
   * Load field dependencies
   * @private
   */
  async loadFieldDependencies(dependencies) {
    const loadPromises = dependencies.map(dep => this.loadDependency(dep));
    await Promise.all(loadPromises);
  }

  /**
   * Load a specific dependency
   * @private
   */
  async loadDependency(dependency) {
    // Implementation would load required modules/APIs
    // This is a placeholder for the dependency loading system
    switch (dependency) {
      case 'linked-records-api':
        // Load linked records functionality
        break;
      case 'volunteer-api':
        // Load volunteer-specific API methods
        break;
      case 'time-utils':
        // Load time/date utilities
        break;
    }
  }

  // Placeholder methods for handlers and validators
  createTextValidator() { return () => ({ isValid: true }); }
  createTextProcessor() { return () => {}; }
  createMultiRecordHandler() { return this.createTextFieldHandler(); }
  createMultiRecordValidator() { return () => ({ isValid: true }); }
  createVolunteerShiftsHandler() { return this.createTextFieldHandler(); }
  createVolunteerShiftsValidator() { return () => ({ isValid: true }); }
  createCheckboxHandler() { return this.createTextFieldHandler(); }
  createCheckboxValidator() { return () => ({ isValid: true }); }
  createSelectHandler() { return this.createTextFieldHandler(); }
  createSelectValidator() { return () => ({ isValid: true }); }

  // Utility methods
  determineFieldType(field) { return 'text'; }
  shouldSkipField(field) { return false; }
  isReadonlyField(field) { return false; }
  hasCustomValidation(field) { return false; }
  getFieldDependencies(field) { return []; }
  validateField(field, data) { return Promise.resolve({ isValid: true }); }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = EnhancedDashboardFieldFactory;
} else {
  window.EnhancedDashboardFieldFactory = EnhancedDashboardFieldFactory;
}
