/**
 * Dashboard Field Factory
 * Creates form fields based on schema definitions
 */

class DashboardFieldFactory {
  constructor(ui, state, errorBoundaries, api) {
    this.ui = ui;
    this.state = state;
    this.errorBoundaries = errorBoundaries;
    this.api = api;
  }

  /**
   * Create a form field based on schema
   * @param {Object} field - The field schema
   * @param {Object} data - The attendee data
   * @param {HTMLElement} container - The container element
   */
  async createField(field, data, container) {
    const fieldConfig = this.getFieldConfig(field);
    const handler = this.getFieldHandler(fieldConfig.type);
    
    if (handler) {
      return await handler.call(this, field, data, container, fieldConfig);
    } else {
      console.warn(`No handler found for field type: ${fieldConfig.type}`);
      return this.createBasicField(field, data, container, fieldConfig);
    }
  }

  /**
   * Get field configuration based on schema
   * @private
   */
  getFieldConfig(field) {
    return {
      type: this.getFieldType(field),
      isReadonly: this.isReadonlyField(field),
      isCheckbox: field.type === 'checkbox',
      shouldSkip: this.shouldSkipField(field)
    };
  }

  /**
   * Public method to check if field should be skipped (used by controller)
   * @param {Object} field - The field schema
   * @returns {boolean}
   */
  shouldSkipField(field) {
    return field.type === 'formula' || 
           field.type === 'lookup' || 
           field.type === 'rollup' || 
           field.name === 'Access key';
  }

  /**
   * Determine field type for rendering
   * @private
   */
  getFieldType(field) {
    if (field.type === 'multipleRecordLinks') {
      if (field.name === 'Volunteer shifts') return 'volunteer-shifts';
      if (field.name === 'Sessions' || field.name === 'Applications') return 'multi-record';
      return 'linked-record';
    }
    return 'basic';
  }

  /**
   * Check if field should be readonly
   * @private
   */
  isReadonlyField(field) {
    return field.name === 'Email' || field.name === 'Registration Status';
  }

  /**
   * Check if field should be skipped
   * @private
   */
  shouldSkipField(field) {
    return field.type === 'formula' || 
           field.type === 'lookup' || 
           field.type === 'rollup' || 
           field.name === 'Access key';
  }

  /**
   * Get field handler based on type
   * @private
   */
  getFieldHandler(type) {
    const handlers = {
      'volunteer-shifts': this.createVolunteerShiftsField,
      'multi-record': this.createMultiRecordField,
      'linked-record': this.createLinkedRecordField,
      'basic': this.createBasicField
    };
    
    return handlers[type];
  }

  /**
   * Create a basic form field
   * @private
   */
  async createBasicField(field, data, container, config) {
    const fieldContainer = this.ui.createFieldContainer(field, config.isCheckbox);
    const input = this.ui.createInputElement(field, config.isReadonly);
    
    if (config.isCheckbox) {
      fieldContainer.appendChild(input);
    } else {
      fieldContainer.appendChild(input);
    }

    container.appendChild(fieldContainer);
    return { element: fieldContainer, input };
  }

  /**
   * Create volunteer shifts field
   * @private
   */
  async createVolunteerShiftsField(field, data, container, config) {
    const fieldContainer = this.ui.createFieldContainer(field);
    const input = this.createLoadingInput(field, 'Loading volunteer shifts...');
    
    fieldContainer.appendChild(input);
    container.appendChild(fieldContainer);

    // Show loading state
    this.ui.showFieldLoading(field.id);

    try {
      const fieldValue = data[field.name] || data[field.id] || [];
      const userShiftIds = Array.isArray(fieldValue) ? 
        fieldValue.map(item => typeof item === 'string' ? item : (item.id || item)) : [];

      // OPTIMIZATION: Use hard-coded volunteer shifts instead of API call
      console.log('Using hard-coded volunteer shifts (API call saved)');
      input.placeholder = 'Processing volunteer shifts...';
      
      // Get hard-coded volunteer shifts
      const allShifts = DashboardVolunteerShiftConstants.getVolunteerShifts();
      
      if (allShifts && allShifts.length > 0) {
        await this.ui.createVolunteerShiftsCheckboxList(
          allShifts, 
          userShiftIds, 
          input
        );
      } else {
        input.value = 'No volunteer shifts available';
      }

      /* COMMENTED OUT: Original API-based loading (preserved for potential future use)
      const loadVolunteerShifts = this.errorBoundaries.wrapAsyncWithRetry(
        'loadVolunteerShifts',
        async () => {
          input.placeholder = 'Loading volunteer shifts...';
          
          const allShiftsData = await this.api.getLinkedRecords(
            field.options?.linkedTableId, 
            'TRUE()'
          );

          if (allShiftsData.records && allShiftsData.records.length > 0) {
            input.placeholder = 'Processing volunteer shifts...';
            return await this.ui.createVolunteerShiftsCheckboxList(
              allShiftsData.records, 
              userShiftIds, 
              input
            );
          } else {
            input.value = 'No volunteer shifts available';
            return null;
          }
        },
        { 
          maxAttempts: 2, 
          delayMs: 1000,
          shouldRetry: (error) => this.errorBoundaries.isNetworkError(error)
        }
      );

      await loadVolunteerShifts();
      */
    } catch (error) {
      this.handleFieldError(input, error, 'volunteer shifts');
    } finally {
      this.ui.hideFieldLoading(field.id);
    }

    return { element: fieldContainer, input };
  }

  /**
   * Create multi-record field (Sessions/Applications)
   * @private
   */
  async createMultiRecordField(field, data, container, config) {
    const fieldContainer = this.ui.createFieldContainer(field);
    const input = this.createLoadingInput(field, `Loading ${field.name.toLowerCase()}...`);
    
    fieldContainer.appendChild(input);
    container.appendChild(fieldContainer);
    this.ui.showFieldLoading(field.id);

    try {
      const fieldValue = data[field.name] || data[field.id] || [];
      
      if (Array.isArray(fieldValue) && fieldValue.length > 0) {
        await this.loadMultiRecordData(field, fieldValue, input);
      } else {
        input.value = 'No linked records';
      }
    } catch (error) {
      this.handleFieldError(input, error, field.name.toLowerCase());
    } finally {
      this.ui.hideFieldLoading(field.id);
    }

    return { element: fieldContainer, input };
  }

  /**
   * Create linked record field
   * @private
   */
  async createLinkedRecordField(field, data, container, config) {
    const fieldContainer = this.ui.createFieldContainer(field);
    const input = this.createLoadingInput(field, 'Loading linked records...');
    
    fieldContainer.appendChild(input);
    container.appendChild(fieldContainer);
    this.ui.showFieldLoading(field.id);

    try {
      const fieldValue = data[field.name] || data[field.id] || [];
      
      if (Array.isArray(fieldValue) && fieldValue.length > 0) {
        await this.loadLinkedRecordData(field, fieldValue, input);
      } else {
        input.value = 'No linked records';
      }
    } catch (error) {
      this.handleFieldError(input, error, 'linked records');
    } finally {
      this.ui.hideFieldLoading(field.id);
    }

    return { element: fieldContainer, input };
  }

  /**
   * Create loading input element
   * @private
   */
  createLoadingInput(field, placeholder) {
    const input = document.createElement('input');
    input.className = field.name === 'Volunteer shifts' ? 'form-input' : 'form-input readonly';
    input.type = 'text';
    input.id = field.id;
    input.name = field.id;
    input.placeholder = placeholder;
    
    if (field.name !== 'Volunteer shifts') {
      input.readOnly = true;
    }
    
    return input;
  }

  /**
   * Load multi-record data
   * @private
   */
  async loadMultiRecordData(field, fieldValue, input) {
    const loadLinkedRecords = this.errorBoundaries.wrapAsync(
      'loadLinkedRecords',
      async () => {
        input.placeholder = `Loading ${field.name.toLowerCase()}...`;
        
        const recordIds = fieldValue.map(item => 
          typeof item === 'string' ? item : (item.id || item)
        );
        
        const filterFormula = `OR(${recordIds.map(id => `RECORD_ID()="${id}"`).join(',')})`;
        const linkedData = await this.api.getLinkedRecords(
          field.options?.linkedTableId,
          filterFormula
        );

        if (linkedData.records && linkedData.records.length > 0) {
          const tableName = field.name;
          await this.ui.createMultiRecordFields(tableName, linkedData.records, input);
          // Store initial values in controller (would need to be passed in)
          // await this.storeMultiRecordInitialValues(tableName, linkedData.records);
        } else {
          input.value = `${recordIds.length} linked record(s) (details unavailable)`;
        }
      },
      'network'
    );

    await loadLinkedRecords();
  }

  /**
   * Load linked record data
   * @private
   */
  async loadLinkedRecordData(field, fieldValue, input) {
    const loadLinkedRecords = this.errorBoundaries.wrapAsync(
      'loadLinkedRecords',
      async () => {
        const recordIds = fieldValue.map(item => 
          typeof item === 'string' ? item : (item.id || item)
        );
        
        const filterFormula = `OR(${recordIds.map(id => `RECORD_ID()="${id}"`).join(',')})`;
        const linkedData = await this.api.getLinkedRecords(
          field.options?.linkedTableId,
          filterFormula
        );

        if (linkedData.records && linkedData.records.length > 0) {
          const displayNames = linkedData.records.map(record => {
            const primaryField = Object.values(record.fields)[0];
            return primaryField || 'Untitled Record';
          });
          input.value = displayNames.join(', ');
        } else {
          input.value = `${fieldValue.length} linked record(s) (error loading details)`;
        }
      },
      'network'
    );

    await loadLinkedRecords();
  }

  /**
   * Handle field loading errors
   * @private
   */
  handleFieldError(input, error, fieldType) {
    console.error(`Error loading ${fieldType}:`, error);
    input.value = `Error loading ${fieldType}`;
    input.className += ' error-state';
  }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = DashboardFieldFactory;
} else {
  window.DashboardFieldFactory = DashboardFieldFactory;
}
