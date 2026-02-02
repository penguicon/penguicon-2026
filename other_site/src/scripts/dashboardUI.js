/**
 * Dashboard UI Module
 * Handles all DOM manipulation and UI rendering
 */

class DashboardUI {
  constructor() {
    this.elements = {
      accessKeyInput: null,
      loginSection: null,
      dashboardSection: null,
      alertSection: null,
      loadingSection: null,
      saveButton: null,
  fixedSaveButton: null,
  rememberMeCheckbox: null
    };
    this.state = DashboardState.getInstance();
  }

  /**
   * Initialize UI elements and event listeners
   */
  init() {
    this.elements.accessKeyInput = document.getElementById('accessKey');
    this.elements.loginSection = document.getElementById('login');
    this.elements.dashboardSection = document.getElementById('dashboard');
    this.elements.alertSection = document.getElementById('alert');
    this.elements.loadingSection = document.getElementById('loading');
    this.elements.saveButton = document.querySelector('.form-save-button');
    this.elements.fixedSaveButton = document.getElementById('fixedSaveButton');

    // Inject and initialize "Remember me" behavior
    this.setupRememberMe();

    this.setupEventListeners();
    this.initializeLoadingStates();
    this.setupFixedSaveButton();
  }

  /**
   * Create and wire up the "Remember me on this browser" checkbox under the access code field.
   * Prefill the access code from localStorage if previously saved.
   */
  setupRememberMe() {
    const accessInput = this.elements.accessKeyInput;
    if (!accessInput) return;

    // Avoid duplicating if init is called more than once
    if (!this.elements.loginSection || this.elements.loginSection.querySelector('#rememberMeCheckbox')) {
      // Still try to hydrate state from storage
      const saved = localStorage.getItem('dashboardRememberMe') === 'true';
      const savedCode = localStorage.getItem('dashboardAccessCode') || '';
      if (saved && savedCode && accessInput.value === '') {
        accessInput.value = savedCode;
      }
      const existing = this.elements.loginSection?.querySelector('#rememberMeCheckbox');
      if (existing) this.elements.rememberMeCheckbox = existing;
      return;
    }

    // Build checkbox + label container
    const container = document.createElement('div');
    container.className = 'remember-me-container';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.id = 'rememberMeCheckbox';
    checkbox.name = 'rememberMeCheckbox';
    checkbox.className = 'form-checkbox';

    const label = document.createElement('label');
    label.htmlFor = 'rememberMeCheckbox';
    label.className = 'form-field-label checkbox';
    label.textContent = 'Remember me on this browser';

    container.appendChild(checkbox);
    container.appendChild(label);

    // Insert right after the access key input's container if possible
    // Try to place after the input element; if it has a parent container, use that context
    const refNode = accessInput.closest('.form-field-container') || accessInput;
    if (refNode.parentNode) {
      // Insert after
      if (refNode.nextSibling) {
        refNode.parentNode.insertBefore(container, refNode.nextSibling);
      } else {
        refNode.parentNode.appendChild(container);
      }
    } else if (this.elements.loginSection) {
      this.elements.loginSection.appendChild(container);
    }

    this.elements.rememberMeCheckbox = checkbox;

    // Prefill from storage if available
    const saved = localStorage.getItem('dashboardRememberMe') === 'true';
    const savedCode = localStorage.getItem('dashboardAccessCode') || '';
    if (saved) {
      checkbox.checked = true;
      if (savedCode && accessInput.value === '') {
        accessInput.value = savedCode;
      }
    }
  }

  /**
   * Initialize loading states - ensure all loading elements are hidden on startup
   */
  initializeLoadingStates() {
    // Hide inline loading
    if (this.elements.loadingSection) {
      this.elements.loadingSection.classList.remove('show');
    }
    
    
    // Clear all loading states in centralized state
    this.state.clearAllLoading();
    
    // Ensure buttons are not in loading state
    const buttons = document.querySelectorAll('.form-submit-button, .form-save-button');
    buttons.forEach(button => {
      button.disabled = false;
      button.classList.remove('loading');
    });
  }

  /**
   * Setup event listeners for UI interactions
   */
  setupEventListeners() {
    // Access key input validation
    if (this.elements.accessKeyInput) {
      this.elements.accessKeyInput.addEventListener('keypress', (event) => {
        // Only allow alphanumeric characters
        const char = String.fromCharCode(event.which);
        if (!/[a-zA-Z0-9]/.test(char)) {
          event.preventDefault();
        }

        // Fetch record on Enter if 8 characters
        if (event.key === 'Enter') {
          if (this.elements.accessKeyInput.value.length === 8) {
            this.onFetchRecord();
          } else {
            this.showAlert('Access key must be 8 characters');
          }
        }
      });
    }
    
    // Setup form change tracking
    this.setupFormChangeTracking();
  }

  /**
   * Setup form change tracking for dirty field indicators
   */
  setupFormChangeTracking() {
    // Use event delegation to handle dynamically added fields
    document.addEventListener('input', (event) => {
      const target = event.target;
      
      // Only track dashboard form fields
      if (target.classList.contains('form-input') || 
          target.classList.contains('form-select') || 
          target.classList.contains('form-textarea')) {
        this.markFieldAsDirty(target);
      }
    });

    document.addEventListener('change', (event) => {
      const target = event.target;
      
      // Handle checkboxes and volunteer shifts
      if (target.classList.contains('form-checkbox') || 
          target.classList.contains('volunteer-shift-checkbox')) {
        this.markFieldAsDirty(target);
      }
    });
  }

  /**
   * Mark a field as dirty with visual indicators
   * @param {HTMLElement} field - The form field element
   */
  markFieldAsDirty(field) {
    if (!field || field.classList.contains('readonly')) return;
    
    const fieldName = field.name || field.id || 'unknown';
    
    // Get current value
    let currentValue;
    if (field.type === 'checkbox') {
      currentValue = field.checked;
    } else {
      currentValue = field.value;
    }
    
    // Get initial value from state
    const initialValue = this.state.getInitialFieldValue(fieldName);
    
    // Compare current value to initial value
    // Handle case where initial value might be undefined (shouldn't happen if properly initialized)
    let isDifferent = false;
    if (initialValue !== undefined) {
      isDifferent = (currentValue !== initialValue);
    }
    
    if (isDifferent) {
      // Add dirty class to field
      field.classList.add('dirty');
      
      // Find and mark the associated label as dirty
      const fieldContainer = field.closest('.form-field-container, .volunteer-shift-item');
      if (fieldContainer) {
        const label = fieldContainer.querySelector('.form-field-label, .volunteer-shift-label');
        if (label) {
          label.classList.add('dirty');
        }
      }
      
      // Update centralized state
      this.state.setFormDirty(fieldName, true);
    } else {
      // Remove dirty class from field
      field.classList.remove('dirty');
      
      // Find and remove dirty class from associated label
      const fieldContainer = field.closest('.form-field-container, .volunteer-shift-item');
      if (fieldContainer) {
        const label = fieldContainer.querySelector('.form-field-label, .volunteer-shift-label');
        if (label) {
          label.classList.remove('dirty');
        }
      }
      
      // Update centralized state
      this.state.setFormDirty(fieldName, false);
    }

    // Update fixed save button visibility
    this.updateFixedSaveButtonVisibility();
  }

  /**
   * Clear all dirty field indicators
   */
  clearAllDirtyIndicators() {
    // Remove dirty classes from all fields
    const dirtyFields = document.querySelectorAll('.form-input.dirty, .form-select.dirty, .form-textarea.dirty, .form-checkbox.dirty, .volunteer-shift-checkbox.dirty');
    dirtyFields.forEach(field => {
      field.classList.remove('dirty');
    });
    
    // Remove dirty classes from all labels
    const dirtyLabels = document.querySelectorAll('.form-field-label.dirty, .volunteer-shift-label.dirty');
    dirtyLabels.forEach(label => {
      label.classList.remove('dirty');
    });
    
    // Update initial values to current values since save was successful
    const allFields = document.querySelectorAll('.form-input, .form-select, .form-textarea, .form-checkbox, .volunteer-shift-checkbox');
    allFields.forEach(field => {
      const fieldName = field.name || field.id || 'unknown';
      let currentValue;
      if (field.type === 'checkbox') {
        currentValue = field.checked;
      } else {
        currentValue = field.value;
      }
      this.state.setInitialFieldValue(fieldName, currentValue);
    });
    
    // Clear centralized state
    this.state.update('formState', (currentState) => ({
      ...currentState,
      dirtyFields: {}
    }));
    
    // Update fixed save button visibility
    this.updateFixedSaveButtonVisibility();
  }

  /**
   * Show or hide the alert message
   * @param {string} message - The message to show (empty to hide)
   * @param {string} type - Alert type: 'error', 'success', 'warning', 'info'
   */
  showAlert(message = '', type = 'error') {
    if (!this.elements.alertSection) return;

    if (message) {
      this.elements.alertSection.textContent = message;
      
      // Remove all type classes
      this.elements.alertSection.classList.remove('error', 'success', 'warning', 'info');
      
      // Add the specified type class
      if (type && ['error', 'success', 'warning', 'info'].includes(type)) {
        this.elements.alertSection.classList.add(type);
      }
      
      this.elements.alertSection.classList.add('show');
    } else {
      this.elements.alertSection.classList.remove('show', 'error', 'success', 'warning', 'info');
    }
  }

  /**
   * Disable all form inputs (used in critical error scenarios)
   */
  disableAllInputs() {
    const inputs = document.querySelectorAll('.form-input, .form-submit-button, .form-save-button');
    inputs.forEach(input => {
      input.disabled = true;
      input.classList.add('opacity-50', 'cursor-not-allowed');
    });
  }

  /**
   * Enable all form inputs
   */
  enableAllInputs() {
    const inputs = document.querySelectorAll('.form-input, .form-submit-button, .form-save-button');
    inputs.forEach(input => {
      input.disabled = false;
      input.classList.remove('opacity-50', 'cursor-not-allowed');
    });
  }

  /**
   * Switch between login and dashboard views
   * @param {string} view - 'login' or 'dashboard'
   */
  switchView(view) {
    if (view === 'dashboard') {
      this.elements.dashboardSection.classList.add('show');
      this.elements.loginSection.style.display = 'none';
      this.showAlert('');

      // Persist or clear Remember Me state on successful login
      const rememberCb = this.elements.rememberMeCheckbox;
      const accessInput = this.elements.accessKeyInput;
      if (rememberCb && rememberCb.checked) {
        try {
          localStorage.setItem('dashboardRememberMe', 'true');
          if (accessInput && typeof accessInput.value === 'string') {
            localStorage.setItem('dashboardAccessCode', accessInput.value || '');
          }
        } catch (e) {
          // localStorage may be unavailable; fail silently
          console.warn('Unable to persist Remember Me state', e);
        }
      } else {
        try {
          localStorage.removeItem('dashboardRememberMe');
          localStorage.removeItem('dashboardAccessCode');
        } catch (e) {
          console.warn('Unable to clear Remember Me state', e);
        }
      }
    } else {
      this.elements.dashboardSection.classList.remove('show');
      this.elements.loginSection.style.display = 'block';
    }
  }

  /**
   * Create a form field container
   * @param {Object} field - The field schema
   * @param {boolean} isCheckbox - Whether this is a checkbox field
   * @returns {HTMLElement} The field container element
   */
  createFieldContainer(field, isCheckbox = false) {
    const fieldContainer = document.createElement('div');
    fieldContainer.className = isCheckbox ? 'form-field-container checkbox' : 'form-field-container';

    const label = document.createElement('label');
    label.htmlFor = field.id;
    label.innerText = field.name;
    label.className = isCheckbox ? 'form-field-label checkbox' : 'form-field-label';

    // Add tooltip if field has description
    if (field.description && !isCheckbox) {
      const labelContainer = document.createElement('div');
      labelContainer.className = 'form-field-label-container';

      const tooltipContainer = document.createElement('div');
      tooltipContainer.className = 'form-tooltip-container';

      const questionMark = document.createElement('div');
      questionMark.className = 'form-tooltip-trigger';
      questionMark.textContent = '?';

      const tooltipContent = document.createElement('div');
      tooltipContent.className = 'form-tooltip-content';
      tooltipContent.textContent = field.description;

      // Add event listeners for positioning
      questionMark.addEventListener('mouseenter', () => {
        this.positionTooltip(tooltipContent);
      });

      tooltipContainer.appendChild(questionMark);
      tooltipContainer.appendChild(tooltipContent);
      labelContainer.appendChild(label);
      labelContainer.appendChild(tooltipContainer);
      fieldContainer.appendChild(labelContainer);
    } else {
      fieldContainer.appendChild(label);
    }

    return fieldContainer;
  }

  /**
   * Create an input element based on field type
   * @param {Object} field - The field schema
   * @param {boolean} readonly - Whether the field is readonly
   * @returns {HTMLElement} The input element
   */
  createInputElement(field, readonly = false) {
    let input;

    if (readonly && (field.type === 'singleSelect' || field.type === 'multipleSelects')) {
      // For read-only select fields, create a div instead
      input = document.createElement('div');
      input.className = 'form-input readonly-rounded';
      input.style.minHeight = '2.5rem';
      input.style.display = 'flex';
      input.style.alignItems = 'center';
    } else if (field.type === 'multilineText') {
      input = document.createElement('textarea');
      input.className = readonly ? 'form-input readonly' : 'form-textarea';
      if (!readonly) {
        input.rows = 3;
      }
    } else if (field.type === 'checkbox') {
      input = document.createElement('input');
      input.className = 'form-checkbox';
      input.type = 'checkbox';
    } else if (field.type === 'singleSelect') {
      input = document.createElement('select');
      input.className = 'form-select';
      
      // Add empty option
      const emptyOption = document.createElement('option');
      emptyOption.value = '';
      emptyOption.textContent = '-- Select an option --';
      input.appendChild(emptyOption);
      
      // Add options from schema
      if (field.options && field.options.choices) {
        field.options.choices.forEach(choice => {
          const option = document.createElement('option');
          option.value = choice.id;
          option.textContent = choice.name;
          input.appendChild(option);
        });
      }
    } else if (field.type === 'multipleSelects') {
      input = document.createElement('select');
      input.className = 'form-select';
      input.multiple = true;
      input.size = Math.min(field.options?.choices?.length || 3, 5);
      
      // Add options from schema
      if (field.options && field.options.choices) {
        field.options.choices.forEach(choice => {
          const option = document.createElement('option');
          option.value = choice.id;
          option.textContent = choice.name;
          input.appendChild(option);
        });
      }
    } else if (field.type === 'dateTime') {
      input = document.createElement('input');
      input.className = readonly ? 'form-input readonly' : 'form-input';
      input.type = 'datetime-local';
    } else {
      input = document.createElement('input');
      input.className = readonly ? 'form-input readonly' : 'form-input';
      input.type = 'text';
    }

    input.id = field.id;
    input.name = field.id;
    
    if (readonly && input.tagName !== 'DIV') {
      input.readOnly = true;
    }

    return input;
  }

  /**
   * Populate field value
   * @param {HTMLElement} input - The input element
   * @param {Object} field - The field schema
   * @param {*} value - The field value
   */
  populateFieldValue(input, field, value) {
    if (!value && value !== 0 && value !== false) {
      return;
    }

    switch (field.type) {
      case 'checkbox':
        input.checked = !!value;
        break;
      
      case 'singleSelect':
        if (input.tagName === 'DIV') {
          // Read-only display
          const choice = field.options?.choices?.find(c => c.id === value || c.name === value);
          input.textContent = choice ? choice.name : value;
        } else {
          input.value = value;
        }
        break;
      
      case 'multipleSelects':
        if (input.tagName === 'DIV') {
          // Read-only display
          if (Array.isArray(value)) {
            const displayNames = value.map(item => {
              if (typeof item === 'object' && item.name) {
                return item.name;
              } else if (typeof item === 'string') {
                const choice = field.options?.choices?.find(c => c.id === item || c.name === item);
                return choice ? choice.name : item;
              }
              return 'Unknown';
            });
            input.textContent = displayNames.join(', ');
          } else {
            input.textContent = 'No options selected';
          }
        } else {
          // Editable multiple select
          if (Array.isArray(value)) {
            const optionIds = value.map(item => 
              typeof item === 'object' && item.id ? item.id : item
            );
            Array.from(input.options).forEach(option => {
              option.selected = optionIds.includes(option.value);
            });
          }
        }
        break;
      
      case 'dateTime':
        if (value) {
          try {
            const date = new Date(value);
            if (!isNaN(date.getTime())) {
              const year = date.getFullYear();
              const month = String(date.getMonth() + 1).padStart(2, '0');
              const day = String(date.getDate()).padStart(2, '0');
              const hours = String(date.getHours()).padStart(2, '0');
              const minutes = String(date.getMinutes()).padStart(2, '0');
              input.value = `${year}-${month}-${day}T${hours}:${minutes}`;
            }
          } catch (error) {
            console.error('Error parsing datetime value:', error);
            input.value = '';
          }
        }
        break;
      
      default:
        input.value = value;
    }
  }

  /**
   * Create volunteer shifts checkbox list
   * @param {Array} shifts - The volunteer shifts data
   * @param {Array} userShiftIds - The user's current shift IDs
   * @param {HTMLElement} containerInput - The container input element
   */
  async createVolunteerShiftsCheckboxList(shifts, userShiftIds, containerInput) {
    try {
      // Hide the original input
      containerInput.style.display = 'none';
      
      // Create container for the checkbox list
      const shiftsContainer = document.createElement('div');
      shiftsContainer.className = 'volunteer-shifts-container';
      shiftsContainer.id = `volunteer-shifts-${containerInput.id}`;
      
      // Create toggle button
      const toggleButton = document.createElement('button');
      toggleButton.type = 'button';
      toggleButton.className = 'volunteer-shifts-toggle';
      toggleButton.textContent = "Hide shifts I'm not assigned to";

      // Add link to full volunteer shifts page just above the toggle
      const shiftsLink = document.createElement('a');
      shiftsLink.href = '/volunteershifts';
      shiftsLink.textContent = 'View all volunteer shifts';
      shiftsLink.className = 'volunteer-shifts-link';
      shiftsLink.style.display = 'inline-block';
      shiftsLink.style.margin = '0 0 .5rem 0';
      shiftsLink.style.color = '#2563eb';
      shiftsLink.style.textDecoration = 'underline';
      
      let isCurrentlyHiding = false;
      toggleButton.addEventListener('click', function() {
        isCurrentlyHiding = !isCurrentlyHiding;
        const shiftDivs = shiftsContainer.querySelectorAll('.volunteer-shift-item');
        
        shiftDivs.forEach(shiftDiv => {
          const checkbox = shiftDiv.querySelector('input[type="checkbox"]');
          if (isCurrentlyHiding && !checkbox.checked) {
            shiftDiv.style.display = 'none';
          } else {
            shiftDiv.style.display = 'flex';
          }
        });
        
        this.textContent = isCurrentlyHiding ? "Show all shifts" : "Hide shifts I'm not assigned to";
      });
      
      shiftsContainer.appendChild(shiftsLink);
      shiftsContainer.appendChild(toggleButton);
      containerInput.parentNode.appendChild(shiftsContainer);
      
      // Store initial state for change tracking
      this.state.updateVolunteerShiftsInitialState(new Set(userShiftIds));
      
      // OPTIMIZATION: Use hard-coded shift data instead of API call for timeslots
      console.log('Using hard-coded volunteer shift formatting (timeslot API call saved)');

      // Create checkbox for each shift using hard-coded data
      shifts.forEach(shift => {
        const shiftDiv = document.createElement('div');
        shiftDiv.className = 'volunteer-shift-item';
        shiftDiv.id = `shift-container-${shift.id}`;
        
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.className = 'volunteer-shift-checkbox';
        checkbox.id = `volunteer-shift-${shift.id}`;
        checkbox.name = `volunteer-shift-${shift.id}`;
        checkbox.value = shift.id;
        
        // Store initial value BEFORE setting checked to avoid premature events
        const isInitiallyChecked = userShiftIds.includes(shift.id);
        this.state.setInitialFieldValue(checkbox.name, isInitiallyChecked);
        
        // Now set the checked state
        checkbox.checked = isInitiallyChecked;
        
        const label = document.createElement('label');
        label.htmlFor = checkbox.id;
        label.className = 'volunteer-shift-label';
        
        // Build shift display text with job and timeslots
        const shiftText = this.formatShiftLabel(shift);
        label.textContent = shiftText;
        
        // Make initially assigned shifts bold
        if (checkbox.checked) {
          label.innerHTML = `<strong>${shiftText}</strong>`;
        }
        
        shiftDiv.appendChild(checkbox);
        shiftDiv.appendChild(label);
        shiftsContainer.appendChild(shiftDiv);
      });
      
    } catch (error) {
      console.error('Error creating volunteer shifts checkbox list:', error);
      containerInput.value = 'Error creating volunteer shifts list';
    }
  }

  /**
   * Enhance shifts with timeslot information
   * @param {Array} shifts - The volunteer shifts data
   * @returns {Promise<Array>} Shifts enhanced with timeslot data
   */
  async enhanceShiftsWithTimeslots(shifts) {
    try {
      // Fetch all timeslots to find which ones reference each volunteer shift
      const timeslotsResponse = await fetch(`/.netlify/functions/getLinkedRecords?tableId=tbltsZx0muM66SUVb&filter=1`);
      const timeslotsData = await timeslotsResponse.json();
      
      if (!timeslotsData.records) {
        console.warn('No timeslots data received, falling back to uid parsing');
        return this.fallbackToUidParsing(shifts);
      }

      // Create a map of volunteer shift ID to timeslot objects
      const shiftTimeslotsMap = new Map();
      
      timeslotsData.records.forEach(timeslot => {
        const volunteerShifts = timeslot.fields['Volunteer shifts'] || [];
        
        volunteerShifts.forEach(shiftId => {
          if (!shiftTimeslotsMap.has(shiftId)) {
            shiftTimeslotsMap.set(shiftId, []);
          }
          
          // Store timeslot data for processing
          const timeslotData = {
            startTime: timeslot.fields['Start time standard'] || '',
            endTime: timeslot.fields['End time standard'] || '',
            day: timeslot.fields['Day'] || '',
            startMilitary: timeslot.fields['Start time military'] || 0,
            endMilitary: timeslot.fields['End time military'] || 0,
            date: timeslot.fields['Date'] || '',
            timeslotName: timeslot.fields['Timeslotname'] || 'Unknown time'
          };
          
          shiftTimeslotsMap.get(shiftId).push(timeslotData);
        });
      });
      
      // Enhance each shift with its timeslots
      const enhancedShifts = shifts.map(shift => {
        const shiftId = shift.id;
        const timeslots = shiftTimeslotsMap.get(shiftId) || [];
        
        // Sort timeslots by date and start time
        const sortedTimeslots = timeslots.sort((a, b) => {
          // First sort by date
          if (a.date && b.date && a.date !== b.date) {
            return new Date(a.date) - new Date(b.date);
          }
          // Then sort by start time (military time)
          return a.startMilitary - b.startMilitary;
        });
        
        // Group timeslots by day and merge consecutive ones
        const mergedTimeslots = this.mergeConsecutiveTimeslots(sortedTimeslots);
        
        console.log(`Shift ${shift.fields.Job} (${shiftId}): found ${sortedTimeslots.length} timeslots, merged to ${mergedTimeslots.length}:`, mergedTimeslots);
        
        return {
          ...shift,
          enhancedTimeslots: mergedTimeslots
        };
      });

      return enhancedShifts;

    } catch (error) {
      console.error('Error enhancing shifts with timeslots:', error);
      // Fall back to uid parsing if API call fails
      return this.fallbackToUidParsing(shifts);
    }
  }

  /**
   * Merge consecutive timeslots on the same day
   * @param {Array} timeslots - Array of timeslot objects
   * @returns {Array} Array of merged timeslot strings
   */
  mergeConsecutiveTimeslots(timeslots) {
    if (timeslots.length === 0) return [];
    
    // Group by day first
    const dayGroups = {};
    timeslots.forEach(timeslot => {
      const day = timeslot.day;
      if (!dayGroups[day]) {
        dayGroups[day] = [];
      }
      dayGroups[day].push(timeslot);
    });
    
    const mergedResults = [];
    
    // Process each day group
    Object.keys(dayGroups).forEach(day => {
      const dayTimeslots = dayGroups[day];
      
      if (dayTimeslots.length === 1) {
        // Single timeslot for this day
        const ts = dayTimeslots[0];
        if (ts.startTime && ts.endTime && ts.day) {
          mergedResults.push(`${ts.startTime}-${ts.endTime} ${ts.day}`);
        } else {
          mergedResults.push(ts.timeslotName);
        }
        return;
      }
      
      // Multiple timeslots - try to merge consecutive ones
      const sortedDayTimeslots = dayTimeslots.sort((a, b) => a.startMilitary - b.startMilitary);
      const merged = [];
      let currentGroup = [sortedDayTimeslots[0]];
      
      for (let i = 1; i < sortedDayTimeslots.length; i++) {
        const current = sortedDayTimeslots[i];
        const lastInGroup = currentGroup[currentGroup.length - 1];
        
        // Check if current timeslot is consecutive or overlapping with the last one in the group
        // For overlapping or consecutive timeslots, we want to merge them
        const timeDiff = current.startMilitary - lastInGroup.endMilitary;
        const isConsecutiveOrOverlapping = timeDiff <= 10; // 10 minutes gap or less (including negative for overlaps)
        
        if (isConsecutiveOrOverlapping) {
          // Add to current group
          currentGroup.push(current);
        } else {
          // Start new group - process the current group first
          merged.push(this.formatTimeslotGroup(currentGroup));
          currentGroup = [current];
        }
      }
      
      // Don't forget the last group
      merged.push(this.formatTimeslotGroup(currentGroup));
      
      mergedResults.push(...merged);
    });
    
    return mergedResults;
  }

  /**
   * Format a group of consecutive timeslots
   * @param {Array} group - Array of consecutive timeslot objects
   * @returns {string} Formatted timeslot string
   */
  formatTimeslotGroup(group) {
    if (group.length === 0) return 'Unknown time';
    if (group.length === 1) {
      const ts = group[0];
      if (ts.startTime && ts.endTime && ts.day) {
        return `${ts.startTime}-${ts.endTime} ${ts.day}`;
      }
      return ts.timeslotName;
    }
    
    // Multiple consecutive timeslots - use start of first and end of last
    const first = group[0];
    const last = group[group.length - 1];
    
    if (first.startTime && last.endTime && first.day) {
      return `${first.startTime}-${last.endTime} ${first.day}`;
    }
    
    // Fallback to individual names
    return group.map(ts => ts.timeslotName).join(', ');
  }

  /**
   * Fallback method to parse timeslot info from uid field
   * @param {Array} shifts - The volunteer shifts data
   * @returns {Array} Shifts with fallback timeslot info
   */
  fallbackToUidParsing(shifts) {
    return shifts.map(shift => {
      const uid = shift.fields.uid;
      let timeslotInfo = [];
      
      if (uid) {
        const jobName = shift.fields.Job;
        if (jobName && uid.startsWith(jobName)) {
          const timeslotPart = uid.substring(jobName.length).trim();
          if (timeslotPart) {
            timeslotInfo = [timeslotPart];
          }
        } else {
          timeslotInfo = [uid];
        }
      }
      
      return {
        ...shift,
        enhancedTimeslots: timeslotInfo
      };
    });
  }

  /**
   * Get timeslot table information from schema
   * @returns {Promise<Object|null>} Timeslot table info or null
   */
  async getTimeslotTableInfo() {
    try {
      const response = await fetch('/.netlify/functions/getSchema');
      const schemaData = await response.json();
      
      if (schemaData.tables) {
        // Look for a table that sounds like timeslots
        const timeslotTable = schemaData.tables.find(table => 
          table.name.toLowerCase().includes('timeslot') ||
          table.name.toLowerCase().includes('time') ||
          table.name.toLowerCase().includes('slot') ||
          table.name.toLowerCase().includes('schedule')
        );
        
        if (timeslotTable) {
          // Find the primary field or a field that looks like a name/title
          const displayField = timeslotTable.fields.find(field => 
            field.name.toLowerCase().includes('timeslotname') ||
            field.name.toLowerCase().includes('name') ||
            field.name.toLowerCase().includes('title') ||
            field.name.toLowerCase().includes('time') ||
            field.type === 'singleLineText'
          );
          
          return {
            tableId: timeslotTable.id,
            tableName: timeslotTable.name,
            displayFieldName: displayField ? displayField.name : 'Name'
          };
        }
      }
      
      return null;
    } catch (error) {
      console.warn('Could not get schema information:', error);
      return null;
    }
  }

  /**
   * Parse the timeslot field from shift data
   * @param {*} timeslotField - The timeslot field value (could be array, string, etc.)
   * @returns {Array} Array of timeslot strings
   */
  parseTimeslotField(timeslotField) {
    if (!timeslotField) {
      return [];
    }

    // If it's already an array of strings, return it
    if (Array.isArray(timeslotField) && timeslotField.every(item => typeof item === 'string')) {
      return timeslotField;
    }

    // If it's an array of objects with names/labels
    if (Array.isArray(timeslotField)) {
      return timeslotField.map(item => {
        if (typeof item === 'string') return item;
        if (typeof item === 'object' && item !== null) {
          return item.name || item.label || item.value || item.toString();
        }
        return String(item);
      });
    }

    // If it's a single string
    if (typeof timeslotField === 'string') {
      return [timeslotField];
    }

    // If it's something else, try to convert to string
    return [String(timeslotField)];
  }

  /**
   * Format shift label with job and timeslot information
   * @param {Object} shift - The shift data with enhanced timeslot information
   * @returns {string} Formatted label text
   */
  formatShiftLabel(shift) {
    // OPTIMIZATION: Use hard-coded shift data instead of API-enhanced timeslots
    return DashboardVolunteerShiftConstants.formatShiftLabel(shift);
    
    /* COMMENTED OUT: Original timeslot-enhanced formatting (preserved for potential future use)
    const jobName = shift.fields.Job || 'Unknown Job';
    
    if (!shift.enhancedTimeslots || shift.enhancedTimeslots.length === 0) {
      return jobName;
    }

    // Extract display text from enhanced timeslots (now they're just strings)
    const timeslotTexts = shift.enhancedTimeslots.filter(text => text && text !== 'undefined' && text !== 'null');

    if (timeslotTexts.length === 0) {
      return jobName;
    }

    return `${jobName} (${timeslotTexts.join(', ')})`;
    */
  }

  /**
   * Position tooltip relative to dashboard element
   * @param {HTMLElement} tooltipContent - The tooltip content element
   */
  positionTooltip(tooltipContent) {
    const dashboard = document.getElementById('dashboard');
    if (!dashboard) return;
    
    const dashboardRect = dashboard.getBoundingClientRect();
    const trigger = tooltipContent.parentElement.querySelector('.form-tooltip-trigger');
    if (!trigger) return;
    
    const triggerRect = trigger.getBoundingClientRect();
    
    // Position tooltip above the trigger element
    tooltipContent.style.position = 'fixed';
    tooltipContent.style.top = (triggerRect.top - tooltipContent.offsetHeight - 10) + 'px';
    tooltipContent.style.left = dashboardRect.left + 'px';
    tooltipContent.style.width = dashboardRect.width + 'px';
    tooltipContent.style.right = 'auto';
    tooltipContent.style.bottom = 'auto';
    
    // Position the arrow to point to the trigger
    if (tooltipContent.style.setProperty) {
      const arrowLeft = triggerRect.left - dashboardRect.left + (triggerRect.width / 2);
      tooltipContent.style.setProperty('--arrow-left', arrowLeft + 'px');
    }
  }

  /**
   * Collect form data from all inputs
   * @returns {Object} The collected form data
   */
  collectFormData() {
    const formData = {};
    const multiRecordUpdates = {
      sessions: {},
      'volunteer-shifts': {},
      applications: {}
    };
    const personUpdates = {};
    
    const inputs = document.querySelectorAll('#dashboard input, #dashboard textarea, #dashboard select');
    
    inputs.forEach(input => {
      if (input.id && input.id !== 'saveChanges' && !input.readOnly && !input.disabled) {
        const personField = input.getAttribute('data-person-field');
        if (personField) {
          personUpdates[personField] = input.value || '';
          return;
        }
        // Check if this is a multi-record field (sessions, volunteer-shifts, applications)
        if (input.id.startsWith('sessions_') || input.id.startsWith('volunteer-shifts_') || input.id.startsWith('applications_')) {
          // Extract record type, record ID from the input ID
          const parts = input.id.split('_');
          if (parts.length >= 3) {
            const recordType = parts[0];
            const recordId = parts[1];
            
            // Get the actual field name from the data attribute
            const fieldName = input.getAttribute('data-field-name');
            if (!fieldName) {
              console.warn('Missing field name for input:', input.id);
              return;
            }
            
            console.log(`DEBUG: Processing ${recordType} field - ID: ${input.id}, Field Name: ${fieldName}, Value: ${input.value}`);
            
            if (!multiRecordUpdates[recordType][recordId]) {
              multiRecordUpdates[recordType][recordId] = {};
            }
            
            let value;
            if (input.type === 'checkbox') {
              value = input.checked;
            } else if (input.tagName === 'SELECT' && input.multiple) {
              // Handle multiple select
              value = Array.from(input.selectedOptions).map(option => option.value);
            } else if (input.tagName === 'SELECT') {
              // Handle single select
              value = input.value;
            } else if (input.type === 'datetime-local') {
              // Handle datetime fields - convert datetime-local format to ISO string
              if (input.value && input.value.trim() !== '') {
                try {
                  const date = new Date(input.value);
                  if (!isNaN(date.getTime())) {
                    value = date.toISOString();
                  }
                } catch (error) {
                  console.error('Error converting datetime value:', error);
                  value = input.value;
                }
              } else {
                value = '';
              }
            } else {
              value = input.value;
              
              // Check if this is a duration field and convert minutes back to seconds
              const fieldLabel = input.previousElementSibling?.textContent || '';
              if (fieldLabel.includes('(in minutes)') && value && !isNaN(value)) {
                value = parseInt(value) * 60; // Convert minutes to seconds
              }
            }
            
            multiRecordUpdates[recordType][recordId][fieldName] = value;
          }
        } else if (input.name && input.name.startsWith('volunteer-shift-')) {
          // Handle volunteer shift checkboxes - these will be processed separately
          // Skip individual processing here
        } else {
          // Regular attendee field
          if (input.type === 'checkbox') {
            if (input.checked) {
              formData[input.id] = true;
            }
          } else if (input.type === 'select-multiple') {
            const selectedValues = Array.from(input.selectedOptions).map(option => option.value);
            if (selectedValues.length > 0) {
              formData[input.id] = selectedValues;
            }
          } else if (input.value && input.value.trim() !== '') {
            let value = input.value;
            
            // Check if this looks like a comma-separated list of record IDs (linked records)
            // Record IDs typically start with "rec" and are followed by alphanumeric characters
            if (value.includes(',') && /^rec[a-zA-Z0-9,\s]+$/.test(value.replace(/\s/g, ''))) {
              // Convert comma-separated record IDs to array
              value = value.split(',').map(id => id.trim()).filter(id => id.length > 0);
            }
            
            formData[input.id] = value;
          }
        }
      }
    });
    
    // Add multi-record updates to form data
    formData.multiRecordUpdates = multiRecordUpdates;
    if (Object.keys(personUpdates).length > 0) {
      formData.personUpdates = personUpdates;
    }
    
    console.log('DEBUG: Collected form data:', JSON.stringify(formData, null, 2));
    console.log('DEBUG: Multi-record updates:', JSON.stringify(multiRecordUpdates, null, 2));
    
    return formData;
  }

  /**
   * Collect volunteer shift changes
   * @returns {Array} Array of shift updates
   */
  collectVolunteerShiftChanges() {
    const volunteerShiftCheckboxes = document.querySelectorAll('input[name^="volunteer-shift-"]');
    const initialState = this.state.getVolunteerShiftsInitialState();
    if (volunteerShiftCheckboxes.length === 0 || !initialState) {
      return [];
    }

    const currentState = new Set();
    const volunteerShiftUpdates = [];
    
    // Collect current checkbox states
    volunteerShiftCheckboxes.forEach(checkbox => {
      if (checkbox.checked) {
        const shiftId = checkbox.name.replace('volunteer-shift-', '');
        currentState.add(shiftId);
      }
    });
    
    // Find changes
    
    // Find newly checked shifts (add user to Assignee)
    currentState.forEach(shiftId => {
      if (!initialState.has(shiftId)) {
        volunteerShiftUpdates.push({
          shiftId: shiftId,
          action: 'add'
        });
      }
    });
    
    // Find newly unchecked shifts (remove user from Assignee)
    initialState.forEach(shiftId => {
      if (!currentState.has(shiftId)) {
        volunteerShiftUpdates.push({
          shiftId: shiftId,
          action: 'remove'
        });
      }
    });
    
    return volunteerShiftUpdates;
  }

  /**
   * Update volunteer shift typography after save
   */
  updateVolunteerShiftTypography() {
    const volunteerShiftCheckboxes = document.querySelectorAll('input[name^="volunteer-shift-"]');
    volunteerShiftCheckboxes.forEach(checkbox => {
      const label = document.querySelector(`label[for="${checkbox.id}"]`);
      if (label) {
        const currentText = label.textContent;
        if (checkbox.checked) {
          // This shift is now "initially assigned" - make it bold
          label.innerHTML = `<strong>${currentText}</strong>`;
        } else {
          // This shift is not assigned - remove any bold formatting
          label.innerHTML = currentText;
        }
      }
    });
  }

  /**
   * Helper function to create detailed form fields for multi-record types (Sessions, Applications, Volunteer shifts)
   * @param {string} tableName - Name of the table
   * @param {Array} records - Array of record objects
   * @param {HTMLElement} containerInput - The input element to replace
   */
  async createMultiRecordFields(tableName, records, containerInput) {
    try {
      // Get the table schema to know what fields are available
      const schemaResponse = await fetch(`/.netlify/functions/getSchema`);
      const schemaData = await schemaResponse.json();
      
      const targetTable = schemaData.tables.find(table => table.name === tableName);
      if (!targetTable) {
        console.error(`${tableName} table not found in schema`);
        containerInput.value = `${tableName} (schema unavailable)`;
        return;
      }
      
      // Hide the original input and create a container for the record fields
      containerInput.style.display = 'none';
      
      const recordsContainer = document.createElement('div');
      const containerClass = tableName.toLowerCase().replace(/\s+/g, '-');
      recordsContainer.className = 'form-records-container';
      recordsContainer.id = `${containerClass}-${containerInput.id}`;
      
      // Insert the container after the original input
      containerInput.parentNode.appendChild(recordsContainer);
      
      records.forEach((record, recordIndex) => {
        const recordDiv = document.createElement('div');
        recordDiv.className = 'form-record-item';
        
        const recordTitle = document.createElement('h3');
        recordTitle.className = 'form-record-title';
        
        // Custom title generation for different table types
        let titleValue;
        if (tableName === 'Volunteer shifts') {
          // For volunteer shifts, show Job field + timeslot info
          const jobField = targetTable.fields.find(f => f.name === 'Job');
          const timeslotField = targetTable.fields.find(f => f.name === 'timeslot');
          
          const jobValue = jobField ? (record.fields[jobField.name] || record.fields[jobField.id] || 'Unknown Job') : 'Unknown Job';
          
          // Get timeslot information
          let timeslotInfo = '';
          if (timeslotField && record.fields[timeslotField.name] && Array.isArray(record.fields[timeslotField.name]) && record.fields[timeslotField.name].length > 0) {
            // Set initial title with loading message
            titleValue = `${jobValue} (Loading timeslot info...)`;
            recordTitle.textContent = titleValue;
            recordDiv.appendChild(recordTitle);
            
            // Fetch timeslot details asynchronously
            const timeslotIds = record.fields[timeslotField.name].map(item => 
              typeof item === 'string' ? item : (item.id || item)
            );
            
            // Fetch timeslot details
            const filterFormula = `OR(${timeslotIds.map(id => `RECORD_ID()="${id}"`).join(',')})`;
            fetch(`/.netlify/functions/getLinkedRecords?tableId=${timeslotField.options?.linkedTableId}&filter=${encodeURIComponent(filterFormula)}`)
              .then(response => response.json())
              .then(data => {
                if (data.records && data.records.length > 0) {
                  // Sort timeslots chronologically by date and start time
                  const sortedTimeslots = data.records.sort((a, b) => {
                    // First sort by date
                    const dateA = a.fields.Date || a.fields['fld8PLtrzSYNfa2A9'];
                    const dateB = b.fields.Date || b.fields['fld8PLtrzSYNfa2A9'];
                    
                    if (dateA && dateB && dateA !== dateB) {
                      return new Date(dateA) - new Date(dateB);
                    }
                    
                    // Then sort by start time (military time)
                    const timeA = a.fields['Start time military'] || a.fields['fldwFnBQmdF6A7mmP'] || 0;
                    const timeB = b.fields['Start time military'] || b.fields['fldwFnBQmdF6A7mmP'] || 0;
                    
                    return timeA - timeB;
                  });
                  
                  // Get timeslot names from sorted records
                  const timeslotNames = sortedTimeslots.map(timeslotRecord => {
                    // Look for the "Timeslotname" field which is the primary field
                    return timeslotRecord.fields.Timeslotname || 
                           timeslotRecord.fields[Object.keys(timeslotRecord.fields)[0]] || 
                           'Unknown Timeslot';
                  });
                  recordTitle.textContent = `${jobValue} - Timeslots: ${timeslotNames.join(', ')}`;
                } else {
                  recordTitle.textContent = `${jobValue} (No timeslot details)`;
                }
              })
              .catch(error => {
                console.error('Error fetching timeslot details:', error);
                recordTitle.textContent = `${jobValue} (Error loading timeslots)`;
              });
            
            // Skip the normal title setting below
            titleValue = null;
          } else {
            titleValue = jobValue;
          }
        } else {
          // Default behavior for other tables
          const primaryField = targetTable.fields[0]; // First field is usually the primary field
          titleValue = record.fields[primaryField.name] || record.fields[primaryField.id] || `${tableName} ${recordIndex + 1}`;
        }
        
        // Make sure we always append the title element
        if (titleValue !== null) {
          recordTitle.textContent = titleValue;
        }
        if (!recordDiv.contains(recordTitle)) {
          recordDiv.appendChild(recordTitle);
        }
        
        // For Sessions, add a non-editable Timeslots display (not an input)
        if (tableName === 'Sessions') {
          // Find the Timeslot link field definition
          const timeslotLinkField = targetTable.fields.find(f => f.name === 'Timeslot' && f.type === 'multipleRecordLinks');
          const linkedTimeslotIdsRaw = timeslotLinkField ? (record.fields[timeslotLinkField.name] || record.fields[timeslotLinkField.id] || []) : [];
          const linkedTimeslotIds = Array.isArray(linkedTimeslotIdsRaw)
            ? linkedTimeslotIdsRaw.map(item => typeof item === 'string' ? item : (item?.id || item))
            : [];

          // Only render the section if there are linked timeslots
          const timeslotsFieldContainer = document.createElement('div');
          timeslotsFieldContainer.className = 'form-field-container';

          const timeslotsLabel = document.createElement('label');
          timeslotsLabel.className = 'form-field-label';
          timeslotsLabel.textContent = 'Timeslots';
          timeslotsFieldContainer.appendChild(timeslotsLabel);

          const timeslotsDisplay = document.createElement('div');
          // Reuse existing read-only styling used elsewhere for consistency
          timeslotsDisplay.className = 'form-input readonly-rounded';
          timeslotsDisplay.style.minHeight = '1.5rem';
          timeslotsDisplay.style.display = 'block';

          if (linkedTimeslotIds.length === 0) {
            timeslotsDisplay.textContent = 'None linked';
          } else {
            // Show a lightweight loading indicator while we fetch names
            timeslotsDisplay.textContent = 'Loading timeslots...';
            try {
              const filterFormula = `OR(${linkedTimeslotIds.map(id => `RECORD_ID()="${id}"`).join(',')})`;
              fetch(`/.netlify/functions/getLinkedRecords?tableId=${encodeURIComponent(timeslotLinkField.options?.linkedTableId || '')}&filter=${encodeURIComponent(filterFormula)}`)
                .then(res => res.json())
                .then(data => {
                  const records = Array.isArray(data?.records) ? data.records : [];
                  if (records.length === 0) {
                    timeslotsDisplay.textContent = 'None linked';
                    return;
                  }
                  // Sort by Date then Start time military if available
                  records.sort((a, b) => {
                    const dateA = a.fields?.Date || a.fields?.['fld8PLtrzSYNfa2A9'];
                    const dateB = b.fields?.Date || b.fields?.['fld8PLtrzSYNfa2A9'];
                    if (dateA && dateB && dateA !== dateB) return new Date(dateA) - new Date(dateB);
                    const startA = a.fields?.['Start time military'] || a.fields?.['fldwFnBQmdF6A7mmP'] || 0;
                    const startB = b.fields?.['Start time military'] || b.fields?.['fldwFnBQmdF6A7mmP'] || 0;
                    return startA - startB;
                  });
                  const names = records.map(r => r.fields?.Timeslotname || Object.values(r.fields || {})[0] || 'Unknown Timeslot');
                  // Render as comma-separated text; could be enhanced to chips if desired
                  timeslotsDisplay.textContent = names.join(', ');
                })
                .catch(err => {
                  console.warn('Failed to load timeslot names for Session', record?.id, err);
                  timeslotsDisplay.textContent = 'Error loading timeslots';
                });
            } catch (e) {
              console.warn('Error preparing timeslot fetch for Session', record?.id, e);
              timeslotsDisplay.textContent = 'Error loading timeslots';
            }
          }

          timeslotsFieldContainer.appendChild(timeslotsDisplay);
          recordDiv.appendChild(timeslotsFieldContainer);
        }
        
        // Create fields for each table field (excluding computed ones)
        targetTable.fields.forEach(tableField => {
          // Allow rendering of Sessions -> Seating style (singleSelect); skip other complex/computed fields
          const isSeatingStyleSelect = (tableName === 'Sessions' && tableField.type === 'singleSelect' && tableField.name === 'Seating style');
          // Skip computed fields and complex field types (except the allowed singleSelect above)
          if (tableField.type === 'formula' || tableField.type === 'lookup' || 
              tableField.type === 'rollup' || tableField.type === 'multipleRecordLinks' ||
              (tableField.type === 'singleSelect' && !isSeatingStyleSelect) || tableField.type === 'multipleSelects') {
            return;
          }
          
          // For Volunteer shifts, skip the uid field since we show it in the title
          if (tableName === 'Volunteer shifts' && tableField.name === 'uid') {
            return;
          }

          // Hide Notes field in Applications table
          if (tableName === 'Applications' && tableField.name === 'Notes') {
            return;
          }
          
          const fieldContainer = document.createElement('div');
          
          const label = document.createElement('label');
          
          // Check if this is a duration field and add "in minutes" to the label
          const isDurationField = tableField.name.toLowerCase().includes('duration');
          label.textContent = isDurationField ? `${tableField.name} (in minutes)` : tableField.name;
          
          // Different styling for checkbox vs other field types
          if (tableField.type === 'checkbox') {
            fieldContainer.className = 'form-field-container checkbox';
            label.className = 'form-field-label checkbox';
          } else {
            fieldContainer.className = 'form-field-container';
            label.className = 'form-field-label';
            
            // Add tooltip if field has description
            if (tableField.description) {
              const labelContainer = document.createElement('div');
              labelContainer.className = 'form-field-label-container';
              
              const tooltipContainer = document.createElement('div');
              tooltipContainer.className = 'form-tooltip-container';
              
              const questionMark = document.createElement('div');
              questionMark.className = 'form-tooltip-trigger small';
              questionMark.textContent = '?';
              
              const tooltipContent = document.createElement('div');
              tooltipContent.className = 'form-tooltip-content';
              tooltipContent.textContent = tableField.description;
              
              // Add event listeners for positioning
              questionMark.addEventListener('mouseenter', () => {
                this.positionTooltip(tooltipContent);
              });
              
              tooltipContainer.appendChild(questionMark);
              tooltipContainer.appendChild(tooltipContent);
              labelContainer.appendChild(label);
              labelContainer.appendChild(tooltipContainer);
              fieldContainer.appendChild(labelContainer);
            } else {
              fieldContainer.appendChild(label);
            }
          }
          
          let input;
          if (tableField.type === 'multilineText') {
            input = document.createElement('textarea');
            input.className = 'form-textarea';
            input.rows = 3;
          } else if (tableField.type === 'checkbox') {
            input = document.createElement('input');
            input.className = 'form-checkbox';
            input.type = 'checkbox';
          } else if (tableField.type === 'singleSelect') {
            // Render a select for Sessions -> Seating style
            input = document.createElement('select');
            input.className = 'form-select';

            // Add empty option
            const emptyOption = document.createElement('option');
            emptyOption.value = '';
            emptyOption.textContent = '-- Select an option --';
            input.appendChild(emptyOption);

            // Populate options from schema
            const choices = (tableField.options && tableField.options.choices) ? tableField.options.choices : [];
            choices.forEach(choice => {
              const option = document.createElement('option');
              // Use choice name as value to align with Airtable API expectations
              option.value = choice.name;
              option.textContent = choice.name;
              // Keep the Airtable choice id for matching existing values
              option.dataset.choiceId = choice.id;
              input.appendChild(option);
            });
          } else {
            input = document.createElement('input');
            input.className = 'form-input';
            input.type = 'text';
          }
          
          // Create a unique ID for this record field
          const recordType = tableName.toLowerCase().replace(/\s+/g, '-');
          // Use field name instead of field ID, but encode it to be ID-safe
          const safeFieldName = tableField.name.replace(/[^a-zA-Z0-9]/g, '_');
          input.id = `${recordType}_${record.id}_${safeFieldName}`;
          input.name = input.id;
          // Store the original field name as a data attribute for retrieval
          input.setAttribute('data-field-name', tableField.name);
          
          // Populate with existing value
          let fieldValue = record.fields[tableField.name] || record.fields[tableField.id] || '';
          
          // Convert duration from seconds to minutes if this is a duration field
          if (isDurationField && fieldValue && typeof fieldValue === 'number') {
            fieldValue = Math.round(fieldValue / 60); // Convert seconds to minutes
          }
          
          // Set the value based on field type
          if (tableField.type === 'checkbox') {
            input.checked = !!fieldValue; // Convert to boolean
          } else if (tableField.type === 'singleSelect') {
            // Determine selected option by matching id (data attribute) or name
            let selectedValue = '';
            if (typeof fieldValue === 'string') {
              // Match by name
              const byName = Array.from(input.options).find(opt => opt.value === fieldValue || opt.textContent === fieldValue);
              if (byName) {
                selectedValue = byName.value;
              } else {
                // Or match by Airtable choice id stored in data-choice-id
                const byId = Array.from(input.options).find(opt => opt.dataset.choiceId === fieldValue);
                selectedValue = byId ? byId.value : '';
              }
            } else if (fieldValue && typeof fieldValue === 'object') {
              // Try object with id or name
              if (fieldValue.name) {
                selectedValue = fieldValue.name;
              } else if (fieldValue.id) {
                const byId = Array.from(input.options).find(opt => opt.dataset.choiceId === String(fieldValue.id));
                selectedValue = byId ? byId.value : '';
              }
            }
            input.value = selectedValue;
          } else {
            input.value = fieldValue;
          }
          
          // Add input and label in the right order
          if (tableField.type === 'checkbox') {
            fieldContainer.appendChild(input);
            
            // Handle checkbox labels with tooltips for multi-record fields
            if (tableField.description) {
              const labelContainer = document.createElement('div');
              labelContainer.className = 'form-field-label-container';
              
              const tooltipContainer = document.createElement('div');
              tooltipContainer.className = 'form-tooltip-container';
              
              const questionMark = document.createElement('div');
              questionMark.className = 'form-tooltip-trigger small';
              questionMark.textContent = '?';
              
              const tooltipContent = document.createElement('div');
              tooltipContent.className = 'form-tooltip-content';
              tooltipContent.textContent = tableField.description;
              
              // Add event listeners for positioning
              questionMark.addEventListener('mouseenter', () => {
                this.positionTooltip(tooltipContent);
              });
              
              tooltipContainer.appendChild(questionMark);
              tooltipContainer.appendChild(tooltipContent);
              labelContainer.appendChild(label);
              labelContainer.appendChild(tooltipContainer);
              fieldContainer.appendChild(labelContainer);
            } else {
              fieldContainer.appendChild(label);
            }
          } else {
            fieldContainer.appendChild(input);
          }
          
          recordDiv.appendChild(fieldContainer);
        });
        
        recordsContainer.appendChild(recordDiv);
      });
      
      // Set up change tracking for the newly created fields
      this.setupMultiRecordChangeTracking(recordsContainer);
      
    } catch (error) {
      console.error(`Error creating ${tableName} fields:`, error);
      containerInput.value = `${tableName} (error creating fields)`;
    }
  }

  /**
   * Set up change tracking for multi-record fields
   * @param {HTMLElement} container - The container with the multi-record fields
   */
  setupMultiRecordChangeTracking(container) {
  // Find all form fields in the container and ensure they have initial values stored
  const fields = container.querySelectorAll('.form-input, .form-textarea, .form-checkbox, .form-select');
    
    fields.forEach(field => {
      const fieldName = field.name || field.id;
      if (!fieldName) return;
      
      // Check if we already have an initial value for this field
      const initialValue = this.state.getInitialFieldValue(fieldName);
      if (initialValue === undefined) {
        // Store the current value as initial if not already stored
        let currentValue;
  if (field.type === 'checkbox') {
          currentValue = field.checked;
        } else {
          currentValue = field.value;
        }
        this.state.setInitialFieldValue(fieldName, currentValue);
      }
    });
  }

  /**
   * Show loading state
   * @param {string} message - Loading message
   * @param {string} operation - Operation name for state tracking
   * @param {string} type - Loading type: 'inline', 'overlay', 'button'
   */
  showLoading(message = 'Loading...', operation = 'default', type = 'inline') {
    // Update state
    this.state.setLoading(operation, true);
    
    switch (type) {
      case 'overlay':
        // Overlay loading type now uses inline loading instead of modal overlay
        this.showInlineLoading(message);
        break;
      case 'button':
        this.showButtonLoading(operation);
        break;
      case 'inline':
      default:
        this.showInlineLoading(message);
        break;
    }
  }

  /**
   * Hide loading state
   * @param {string} operation - Operation name for state tracking
   * @param {string} type - Loading type: 'inline', 'overlay', 'button'
   */
  hideLoading(operation = 'default', type = 'inline') {
    // Update state
    this.state.setLoading(operation, false);
    
    switch (type) {
      case 'overlay':
        // Overlay hide now hides inline loading
        this.hideInlineLoading();
        break;
      case 'button':
        this.hideButtonLoading(operation);
        break;
      case 'inline':
      default:
        this.hideInlineLoading();
        break;
    }
  }

  /**
   * Show inline loading indicator
   * @param {string} message - Loading message
   */
  showInlineLoading(message) {
    if (!this.elements.loadingSection) return;
    
    const textElement = this.elements.loadingSection.querySelector('span');
    if (textElement) {
      textElement.textContent = message;
    }
    
    this.elements.loadingSection.classList.add('show');
    this.elements.alertSection?.classList.remove('show');
  }

  /**
   * Hide inline loading indicator
   */
  hideInlineLoading() {
    if (!this.elements.loadingSection) return;
    this.elements.loadingSection.classList.remove('show');
  }



  /**
   * Show button loading state
   * @param {string} operation - Operation name to identify button
   */
  showButtonLoading(operation) {
    const buttons = this.getOperationButtons(operation);
    buttons.forEach(button => {
      button.disabled = true;
      button.classList.add('loading');
    });
  }

  /**
   * Hide button loading state
   * @param {string} operation - Operation name to identify button
   */
  hideButtonLoading(operation) {
    const buttons = this.getOperationButtons(operation);
    buttons.forEach(button => {
      button.disabled = false;
      button.classList.remove('loading');
    });
  }

  /**
   * Get buttons associated with an operation
   * @param {string} operation - Operation name
   * @returns {HTMLElement[]} Array of button elements
   */
  getOperationButtons(operation) {
    switch (operation) {
      case 'fetchRecord':
      case 'fetchAttendee':
      case 'fetchSchema':
        return [document.querySelector('.form-submit-button')].filter(Boolean);
      case 'updateRecord':
      case 'saveChanges':
        const saveButtons = [
          document.querySelector('.form-save-button'),
          document.querySelector('.form-save-button-fixed')
        ].filter(Boolean);
        return saveButtons;
      default:
        return [];
    }
  }

  /**
   * Show field loading state
   * @param {string} fieldName - Field name or selector
   */
  showFieldLoading(fieldName) {
    const field = this.getFieldElement(fieldName);
    if (field) {
      field.classList.add('loading');
    }
  }

  /**
   * Hide field loading state  
   * @param {string} fieldName - Field name or selector
   */
  hideFieldLoading(fieldName) {
    const field = this.getFieldElement(fieldName);
    if (field) {
      field.classList.remove('loading');
    }
  }

  /**
   * Get field element by name or selector
   * @param {string} fieldName - Field name or selector
   * @returns {HTMLElement|null} Field element
   */
  getFieldElement(fieldName) {
    // Try by name attribute first
    let element = document.querySelector(`[name="${fieldName}"]`);
    if (!element) {
      // Try by ID
      element = document.getElementById(fieldName);
    }
    if (!element) {
      // Try as direct selector
      element = document.querySelector(fieldName);
    }
    return element;
  }

  /**
   * Create skeleton loading placeholder
   * @param {string} type - Skeleton type: 'text', 'input', 'field'
   * @returns {HTMLElement} Skeleton element
   */
  createSkeleton(type = 'text') {
    const skeleton = document.createElement('div');
    skeleton.className = 'form-skeleton ';
    
    switch (type) {
      case 'text':
        skeleton.className += 'form-skeleton-text';
        break;
      case 'input':
        skeleton.className += 'form-skeleton-input';
        break;
      case 'field':
        skeleton.innerHTML = `
          <div class="form-skeleton-text" style="width: 30%;"></div>
          <div class="form-skeleton-input"></div>
        `;
        break;
    }
    
    return skeleton;
  }

  /**
   * Show comprehensive loading state for the entire form
   * @param {string} message - Loading message
   */
  showFormLoading(message = 'Loading your information...') {
    // Use inline loading for form loading instead of modal overlay
    this.showLoading(message, 'loadDashboardData', 'inline');
    this.showButtonLoading('fetchRecord');
  }

  /**
   * Hide comprehensive loading state for the entire form
   */
  hideFormLoading() {
    // Hide inline form loading
    this.hideLoading('loadDashboardData', 'inline');
    this.hideButtonLoading('fetchRecord');
  }

  /**
   * Set callback for fetch record event
   * @param {Function} callback - The callback function
   */
  onFetchRecord(callback) {
    if (typeof callback === 'function') {
      this.fetchRecordCallback = callback;
    } else if (this.fetchRecordCallback) {
      this.fetchRecordCallback();
    }
  }

  /**
   * Set callback for update record event
   * @param {Function} callback - The callback function
   */
  onUpdateRecord(callback) {
    if (typeof callback === 'function') {
      this.updateRecordCallback = callback;
    } else if (this.updateRecordCallback) {
      this.updateRecordCallback();
    }
  }

  /**
   * Setup fixed save button functionality
   */
  setupFixedSaveButton() {
    if (!this.elements.fixedSaveButton) return;

    // Initial state - hide the button
    this.updateFixedSaveButtonVisibility();
    
    // Setup scroll listener for positioning
    this.setupScrollListener();
  }

  /**
   * Update fixed save button visibility based on dirty fields
   */
  updateFixedSaveButtonVisibility() {
    if (!this.elements.fixedSaveButton) return;

    const hasDirtyFields = this.state.hasDirtyFields();
    
    if (hasDirtyFields) {
      this.elements.fixedSaveButton.classList.add('show');
      this.updateFixedSaveButtonPosition();
    } else {
      this.elements.fixedSaveButton.classList.remove('show');
    }
  }

  /**
   * Update fixed save button position based on header visibility
   */
  updateFixedSaveButtonPosition() {
    if (!this.elements.fixedSaveButton) return;

    const header = document.querySelector('nav');
    if (!header) {
      // No header found, position at top
      this.elements.fixedSaveButton.classList.remove('below-header');
      this.elements.fixedSaveButton.classList.add('at-top');
      this.elements.fixedSaveButton.style.top = '';
      return;
    }

    const headerRect = header.getBoundingClientRect();
    const headerBottom = headerRect.bottom;

    if (headerBottom > 0) {
      // Header is visible, position below it with dynamic spacing
      this.elements.fixedSaveButton.classList.add('below-header');
      this.elements.fixedSaveButton.classList.remove('at-top');
      
      // Calculate dynamic top position based on actual header height
      // Add 8px spacing on mobile, 12px on larger screens
      const spacing = window.innerWidth >= 640 ? 12 : 8;
      const topPosition = headerBottom + spacing;
      this.elements.fixedSaveButton.style.top = `${topPosition}px`;
    } else {
      // Header is scrolled out, position at top
      this.elements.fixedSaveButton.classList.remove('below-header');
      this.elements.fixedSaveButton.classList.add('at-top');
      this.elements.fixedSaveButton.style.top = '';
    }
  }

  /**
   * Setup scroll event listener for fixed save button positioning
   */
  setupScrollListener() {
    let ticking = false;

    const handleScrollOrResize = () => {
      if (!ticking) {
        requestAnimationFrame(() => {
          this.updateFixedSaveButtonPosition();
          ticking = false;
        });
        ticking = true;
      }
    };

    // Listen for scroll events
    window.addEventListener('scroll', handleScrollOrResize, { passive: true });
    
    // Listen for resize events to handle header line-wrapping
    window.addEventListener('resize', handleScrollOrResize, { passive: true });
    
    // Also listen for orientation changes on mobile devices
    window.addEventListener('orientationchange', () => {
      // Delay slightly to allow the layout to settle after orientation change
      setTimeout(handleScrollOrResize, 100);
    });
  }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = DashboardUI;
} else {
  window.DashboardUI = DashboardUI;
}
