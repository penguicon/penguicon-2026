/**
 * Dashboard Controller Module
 * Coordinates between API, UI, and validation modules
 */

const PERSON_SECTION_FIELDS = ['Name', 'Email', 'Display Name', 'Notes', 'Photo'];
const DASHBOARD_SECTION_ANCHORS = {
  profile: { id: 'dashboard-profile', label: 'Profile' },
  event: { id: 'dashboard-event', label: 'Event' },
  attendance: { id: 'dashboard-attendance', label: 'Attendance' },
  lodging: { id: 'dashboard-lodging', label: 'Lodging' },
  transportation: { id: 'dashboard-transportation', label: 'Transportation' }
};
const DASHBOARD_FIELD_ANCHORS = {
  'Volunteer shifts': { id: 'dashboard-volunteer-shifts', label: 'Volunteer Shifts' },
  'Sessions': { id: 'dashboard-sessions', label: 'Sessions' },
  'Applications': { id: 'dashboard-applications', label: 'Applications' }
};
const LODGING_TOGGLE_FIELD = 'Lodging';
const LODGING_TOGGLE_LABEL = 'Sleeping on-site';
const LODGING_SECTION_FIELDS = [
  'Lodging',
  'Room sharing',
  'What makes a room?',
  'Night owl/early bird',
  'Need to room with same?',
  'Sleep Preference - 1st',
  'Sleep Preference - 2nd',
  'Sleep Preference - 3rd'
];
const LODGING_SECTION_FIELDS_SET = new Set(LODGING_SECTION_FIELDS);
const LODGING_DEPENDENT_FIELDS = new Set(
  LODGING_SECTION_FIELDS.filter(fieldName => fieldName !== LODGING_TOGGLE_FIELD)
);
const TRANSPORTATION_TOGGLE_FIELD = 'Need transportation?';
const TRANSPORTATION_SECTION_FIELDS = [
  'Need transportation?',
  'Travel method',
  'Arrival flight date and time',
  'Arrival airport',
  'Arrival flight number',
  'Departure flight date and time',
  'Departure airport',
  'Departure flight number',
  'Driving from',
  'Driving to'
];
const TRANSPORTATION_SECTION_FIELDS_SET = new Set(TRANSPORTATION_SECTION_FIELDS);
const TRANSPORTATION_DEPENDENT_FIELDS = new Set(
  TRANSPORTATION_SECTION_FIELDS.filter(fieldName => fieldName !== TRANSPORTATION_TOGGLE_FIELD)
);
const DASHBOARD_HIDDEN_FIELDS = new Set(['Payment']);
const SLEEP_PREFERENCE_FIELDS = [
  'Sleep Preference - 1st',
  'Sleep Preference - 2nd',
  'Sleep Preference - 3rd'
];
const SLEEP_PREFERENCE_FIELDS_SET = new Set(SLEEP_PREFERENCE_FIELDS);
const SLEEP_PREFERENCE_OPTIONS = ['Mattress', 'Couch', 'Air mattress', 'Floor'];
const SLEEP_PREFERENCE_OPTION_ALIASES = {
  mattress: ['matress']
};

class DashboardController {
  constructor() {
    this.ui = new DashboardUI();
    this.state = DashboardState.getInstance();
    
    // Initialize error boundaries
    this.errorBoundaries = new DashboardErrorBoundaries(this.state);
    
    // Initialize loading manager
    this.loadingManager = new DashboardLoadingManager(this.ui, this.state);
    
    // Initialize services
    this.updateService = new DashboardUpdateService(this.state, this.ui, DashboardAPI, this.loadingManager);
    this.fieldFactory = new DashboardFieldFactory(this.ui, this.state, this.errorBoundaries, DashboardAPI);
    
    // Setup error event listeners
    this.setupErrorHandlers();
  }

  /**
   * Setup error event handlers
   */
  setupErrorHandlers() {
    // Listen for dashboard errors
    window.addEventListener('dashboardError', (event) => {
      const { error, operation, userMessage } = event.detail;
      this.ui.showAlert(userMessage);
      console.error(`Dashboard error in ${operation}:`, error);
    });

    // Listen for critical errors
    window.addEventListener('dashboardCriticalError', (event) => {
      const { error, operation, userMessage } = event.detail;
      this.ui.showAlert(userMessage, 'error');
      console.error(`CRITICAL Dashboard error in ${operation}:`, error);
      
      // Disable form interactions
      this.ui.disableAllInputs();
    });

    // Listen for network status changes
    window.addEventListener('online', () => {
      this.state.clearError('network');
      this.ui.showAlert('Connection restored', 'success');
    });

    window.addEventListener('offline', () => {
      this.ui.showAlert('You are now offline. Some features may not work.', 'warning');
    });
  }

  /**
   * Initialize the dashboard
   */
  async init() {
    const initOperation = this.errorBoundaries.wrapAsync('initDashboard', async () => {
      this.ui.init();
      
      // Set up event handlers
      this.ui.onFetchRecord(() => this.handleFetchRecord());
      this.ui.onUpdateRecord(() => this.handleUpdateRecord());

    }, 'critical');

    try {
      await initOperation();
    } catch (error) {
      // Critical errors are handled by the error boundary
      console.error('Failed to initialize dashboard:', error);
    }
  }

  /**
   * Handle fetch record request
   */
  async handleFetchRecord() {
    const accessKey = this.ui.elements.accessKeyInput?.value;
    
    // Validate access key
    const validation = DashboardValidator.validateAccessKey(accessKey);
    if (!validation.isValid) {
      this.ui.showAlert(validation.message);
      return;
    }

    const fetchSchemaOperation = this.errorBoundaries.wrapAsyncWithRetry(
      'fetchSchema', 
      () => DashboardAPI.getSchema(),
      { maxAttempts: 2, delayMs: 1000, shouldRetry: (error) => this.errorBoundaries.isNetworkError(error) }
    );

    const fetchAttendeeOperation = this.errorBoundaries.wrapAsync(
      'fetchAttendee',
      () => DashboardAPI.getAttendee(validation.value),
      'auth'
    );

    const fetchOperation = this.errorBoundaries.wrapAsync('loadDashboardData', async () => {
      this.ui.showFormLoading('Loading your information...');
      
      // Fetch schema and attendee data in parallel with individual error handling
      const [schemaData, attendeeBundle] = await Promise.all([
        fetchSchemaOperation(),
        fetchAttendeeOperation()
      ]);

      const attendanceRecord = attendeeBundle?.attendance;
      if (!attendanceRecord) {
        throw new Error('Attendance record missing from response');
      }

      // Update centralized state
      this.state.set('schema', schemaData);
      this.state.set('attendeeData', attendeeBundle);
      this.state.set('currentAttendeeId', attendanceRecord.id);
      this.state.set('accessKey', validation.value);

      // Use loading manager for form building
      this.loadingManager.startLoading('buildForm', 'Building your dashboard...');

      // Build the form
      await this.buildDashboardForm(schemaData, attendanceRecord);
      
      // Complete loading operation
      this.loadingManager.stopLoading('buildForm');
      
      // Switch to dashboard view
      this.ui.switchView('dashboard');
      
      return { schemaData, attendeeData: attendeeBundle };
    }, 'default');

    try {
      await fetchOperation();
    } catch (error) {
      // Error is handled by the error boundary, just ensure loading is cleaned up
      this.loadingManager.stopLoading('buildForm');
      this.ui.hideFormLoading();
    }
  }

  /**
   * Build the dashboard form from schema and data
   * @param {Object} schemaData - The schema data
   * @param {Object} attendanceRecord - The attendee's attendance record
   */
  async buildDashboardForm(schemaData, attendanceRecord) {
    const attendeesTable = schemaData.tables.find(table => table.name === 'Attendees');
    if (!attendeesTable) {
      throw new Error('Attendees table not found in schema');
    }
    if (!attendanceRecord) {
      throw new Error('Attendance record not provided');
    }

    const dashboard = this.ui.elements.dashboardSection;
    dashboard.innerHTML = '';

    const directoryNav = this.buildDashboardDirectory(attendeesTable);
    if (directoryNav) {
      dashboard.appendChild(directoryNav);
    }

    const bundle = this.state.get('attendeeData');

    const personContainer = document.createElement('section');
    personContainer.className = 'form-section';
    personContainer.id = DASHBOARD_SECTION_ANCHORS.profile.id;
    const personHeading = document.createElement('h2');
    personHeading.className = 'form-section-title';
    personHeading.textContent = 'Your Profile';
    personContainer.appendChild(personHeading);
    dashboard.appendChild(personContainer);
    this.renderPersonSection(personContainer, bundle?.person);

    const eventSection = document.createElement('section');
    eventSection.className = 'form-section';
    eventSection.id = DASHBOARD_SECTION_ANCHORS.event.id;
    const heading = document.createElement('h2');
    heading.className = 'form-section-title';
    heading.textContent = this.getEventDisplayText(attendanceRecord, { name: 'Event' }) || 'Event';
    eventSection.appendChild(heading);
    const subheading = document.createElement('p');
    subheading.className = 'form-help-text';
    subheading.textContent = 'You have a different access code for each event you are attending.';
    eventSection.appendChild(subheading);
    dashboard.appendChild(eventSection);

    const attendanceContainer = document.createElement('section');
    attendanceContainer.className = 'form-section';
    attendanceContainer.id = DASHBOARD_SECTION_ANCHORS.attendance.id;
    const attendanceHeading = document.createElement('h2');
    attendanceHeading.className = 'form-section-title';
    attendanceHeading.textContent = 'Attendance Details';
    attendanceContainer.appendChild(attendanceHeading);
    dashboard.appendChild(attendanceContainer);
    const attendanceVisibility = await this.renderAttendanceFields(attendeesTable, attendanceRecord, attendanceContainer);

    // Populate field values and mark as ready
    this.populateFormData(attendanceRecord, attendeesTable.fields);
    this.setupSleepPreferenceOrdering(attendanceVisibility);
    this.setupLodgingSectionVisibility(attendanceVisibility);
    this.setupTransportationSectionVisibility(attendanceVisibility);
    this.state.set('isDashboardReady', true);
  }

  renderPersonSection(container, personRecord) {
    if (!personRecord || !personRecord.fields) {
      const message = document.createElement('p');
      message.className = 'form-help-text';
      message.textContent = 'We could not load your person profile.';
      container.appendChild(message);
      return;
    }
    PERSON_SECTION_FIELDS.forEach(key => {
      if (key === 'Display Name') {
        this.createEditableField(container, key, 'form-input', personRecord.fields[key], 'singleLineText', key);
      } else if (key === 'Notes') {
        this.createEditableField(container, key, 'form-textarea', personRecord.fields[key], 'multilineText', key);
      } else {
        const value = this.formatPersonFieldValue(personRecord.fields[key]);
        this.createReadOnlyField(container, key, value);
      }
    });
    this.storePersonInitialValues(personRecord);
  }

  async renderAttendanceFields(attendeesTable, attendanceRecord, container) {
    if (!attendanceRecord) return null;

    const lodgingFields = [];
    const transportationFields = [];
    const orderedFields = [];
    let lodgingSection = null;
    let transportationSection = null;
    let lodgingToggleInput = null;
    let transportationToggleInput = null;
    const lodgingDependentContainers = [];
    const transportationDependentContainers = [];
    const sleepPreferenceInputs = new Map();
    const sleepPreferenceContainers = new Map();
    let sleepPreferenceSection = null;

    const ensureLodgingSection = () => {
      if (lodgingSection) return lodgingSection;
      const section = document.createElement('section');
      section.className = 'form-section';
      section.id = DASHBOARD_SECTION_ANCHORS.lodging.id;

      const title = document.createElement('h3');
      title.className = 'form-section-title';
      title.textContent = 'Lodging';
      section.appendChild(title);

      container.appendChild(section);
      lodgingSection = section;
      return section;
    };

    const ensureTransportationSection = () => {
      if (transportationSection) return transportationSection;
      const section = document.createElement('section');
      section.className = 'form-section';
      section.id = DASHBOARD_SECTION_ANCHORS.transportation.id;

      const title = document.createElement('h3');
      title.className = 'form-section-title';
      title.textContent = 'Transportation';
      section.appendChild(title);

      container.appendChild(section);
      transportationSection = section;
      return section;
    };

    const renderField = async (field, targetContainer) => {
      const fieldResult = await this.createFormField(field, attendanceRecord.fields, targetContainer);
      const anchorConfig = DASHBOARD_FIELD_ANCHORS[field.name];
      if (anchorConfig && fieldResult?.element) {
        fieldResult.element.id = anchorConfig.id;
      }

      if (field.name === LODGING_TOGGLE_FIELD && fieldResult?.element) {
        const label = fieldResult.element.querySelector('.form-field-label');
        if (label) {
          label.textContent = LODGING_TOGGLE_LABEL;
        }
        lodgingToggleInput = fieldResult?.input || lodgingToggleInput;
      }

      if (field.name === TRANSPORTATION_TOGGLE_FIELD && fieldResult?.element) {
        transportationToggleInput = fieldResult?.input || transportationToggleInput;
      }

      if (SLEEP_PREFERENCE_FIELDS_SET.has(field.name)) {
        if (fieldResult?.input) {
          sleepPreferenceInputs.set(field.name, fieldResult.input);
        }
        if (fieldResult?.element) {
          sleepPreferenceContainers.set(field.name, fieldResult.element);
          sleepPreferenceSection = sleepPreferenceSection || targetContainer;
        }
      }

      if (LODGING_DEPENDENT_FIELDS.has(field.name) && fieldResult?.element) {
        fieldResult.element.classList.add('lodging-dependent');
        lodgingDependentContainers.push(fieldResult.element);
      }

      if (TRANSPORTATION_DEPENDENT_FIELDS.has(field.name) && fieldResult?.element) {
        fieldResult.element.classList.add('transportation-dependent');
        transportationDependentContainers.push(fieldResult.element);
      }
    };

    const renderLodgingSection = async () => {
      if (!lodgingFields.length) return;
      const section = ensureLodgingSection();
      for (const field of lodgingFields) {
        await renderField(field, section);
      }
    };

    const renderTransportationSection = async () => {
      if (!transportationFields.length) return;
      const section = ensureTransportationSection();
      for (const field of transportationFields) {
        await renderField(field, section);
      }
    };

    for (const field of attendeesTable.fields) {
      if (this.isPersonField(field.name) || field.name === 'Event') continue;
      if (field.type === 'formula' || field.type === 'lookup' || field.type === 'rollup' || 
          field.name === 'Access key') {
        continue;
      }
      if (DASHBOARD_HIDDEN_FIELDS.has(field.name)) {
        continue;
      }

      if (LODGING_SECTION_FIELDS_SET.has(field.name)) {
        lodgingFields.push(field);
        continue;
      }

      if (TRANSPORTATION_SECTION_FIELDS_SET.has(field.name)) {
        transportationFields.push(field);
        continue;
      }

      orderedFields.push(field);
    }

    let lodgingInserted = false;
    let transportationInserted = false;
    const insertLodgingAndTransportation = async () => {
      if (!lodgingInserted) {
        await renderLodgingSection();
        lodgingInserted = true;
      }
      if (!transportationInserted) {
        await renderTransportationSection();
        transportationInserted = true;
      }
    };

    for (const field of orderedFields) {
      if (field.name === 'Sessions' && !lodgingInserted) {
        await insertLodgingAndTransportation();
      }

      await renderField(field, container);
    }

    if (!lodgingInserted || !transportationInserted) {
      await insertLodgingAndTransportation();
    }

    return {
      toggleInput: lodgingToggleInput,
      dependentContainers: lodgingDependentContainers,
      transportation: {
        toggleInput: transportationToggleInput,
        dependentContainers: transportationDependentContainers
      },
      sleepPreference: {
        selects: SLEEP_PREFERENCE_FIELDS.map(fieldName => sleepPreferenceInputs.get(fieldName)).filter(Boolean),
        containers: SLEEP_PREFERENCE_FIELDS.map(fieldName => sleepPreferenceContainers.get(fieldName)).filter(Boolean),
        section: sleepPreferenceSection
      }
    };
  }

  buildDashboardDirectory(attendeesTable) {
    const sections = this.getDashboardDirectorySections(attendeesTable);
    if (!sections.length) return null;

    const nav = document.createElement('nav');
    nav.className = 'form-directory';
    nav.id = 'dashboard-directory';
    nav.setAttribute('aria-label', 'Dashboard sections');

    const title = document.createElement('div');
    title.className = 'form-directory-title';
    title.textContent = 'Jump to:';
    nav.appendChild(title);

    const links = document.createElement('div');
    links.className = 'form-directory-links';

    sections.forEach(section => {
      const link = document.createElement('a');
      link.className = 'form-directory-link';
      link.href = `#${section.id}`;
      link.textContent = section.label;
      links.appendChild(link);
    });

    nav.appendChild(links);
    return nav;
  }

  getDashboardDirectorySections(attendeesTable) {
    const hasLodgingFields = attendeesTable?.fields?.some(field => LODGING_SECTION_FIELDS_SET.has(field.name));
    const hasTransportationFields = attendeesTable?.fields?.some(field => TRANSPORTATION_SECTION_FIELDS_SET.has(field.name));
    const sections = [
      DASHBOARD_SECTION_ANCHORS.profile,
      DASHBOARD_SECTION_ANCHORS.event,
      DASHBOARD_SECTION_ANCHORS.attendance
    ];
    if (hasLodgingFields) {
      sections.push(DASHBOARD_SECTION_ANCHORS.lodging);
    }
    if (hasTransportationFields) {
      sections.push(DASHBOARD_SECTION_ANCHORS.transportation);
    }

    if (!attendeesTable || !Array.isArray(attendeesTable.fields)) {
      return sections;
    }

    const fieldSections = attendeesTable.fields
      .map(field => DASHBOARD_FIELD_ANCHORS[field.name])
      .filter(Boolean);

    return sections.concat(fieldSections);
  }

  setupSleepPreferenceOrdering(lodgingVisibility) {
    const sleepPreference = lodgingVisibility?.sleepPreference;
    if (!sleepPreference) return;

    const { selects, containers, section } = sleepPreference;
    if (!section || !Array.isArray(selects) || selects.length === 0) return;

    const existing = section.querySelector('.sleep-preference-order');
    if (existing) {
      existing.remove();
    }

    containers.forEach(container => {
      if (container) {
        container.dataset.lodgingAlwaysHidden = 'true';
        container.classList.add('hidden');
      }
    });

    const normalizePreference = (value = '') => value.toLowerCase().replace(/\s+/g, '').trim();

    const optionLookup = new Map();
    const valueLookup = new Map();
    const optionSource = selects.find(select => select && select.options && select.options.length > 0);

    if (optionSource) {
      Array.from(optionSource.options).forEach(option => {
        if (!option.value) return;
        const label = (option.textContent || option.value).trim();
        const entry = { value: option.value, label };
        optionLookup.set(normalizePreference(label), entry);
        optionLookup.set(normalizePreference(option.value), entry);
        valueLookup.set(option.value, label);
      });
    }

    const resolveOption = (label) => {
      const normalized = normalizePreference(label);
      let match = optionLookup.get(normalized);
      if (!match && SLEEP_PREFERENCE_OPTION_ALIASES[normalized]) {
        for (const alias of SLEEP_PREFERENCE_OPTION_ALIASES[normalized]) {
          match = optionLookup.get(normalizePreference(alias));
          if (match) break;
        }
      }
      return match;
    };

    const items = [];
    const seen = new Set();
    const addItem = (entry) => {
      if (!entry || seen.has(entry.value)) return;
      seen.add(entry.value);
      items.push(entry);
    };

    SLEEP_PREFERENCE_OPTIONS.forEach(label => {
      const match = resolveOption(label);
      if (match) {
        addItem(match);
      } else {
        addItem({ value: label, label });
      }
    });

    const selectedValues = selects.map(select => select?.value).filter(Boolean);
    selectedValues.forEach(value => {
      if (!seen.has(value)) {
        addItem({ value, label: valueLookup.get(value) || value });
      }
    });

    if (items.length === 0) return;

    const order = [];
    const orderedSet = new Set();
    selectedValues.forEach(value => {
      const item = items.find(entry => entry.value === value);
      if (item && !orderedSet.has(item.value)) {
        order.push(item);
        orderedSet.add(item.value);
      }
    });
    items.forEach(item => {
      if (!orderedSet.has(item.value)) {
        order.push(item);
        orderedSet.add(item.value);
      }
    });

    const wrapper = document.createElement('div');
    wrapper.className = 'sleep-preference-order lodging-dependent';

    const header = document.createElement('div');
    header.className = 'sleep-preference-header';
    header.textContent = 'Sleep preference order';

    const help = document.createElement('p');
    help.className = 'sleep-preference-help';
    help.textContent = 'Move options left or right to rank them. The leftmost three will save to your preferences.';

    const list = document.createElement('div');
    list.className = 'sleep-preference-list';

    wrapper.appendChild(header);
    wrapper.appendChild(help);
    wrapper.appendChild(list);

    const updateSelects = () => {
      selects.forEach((select, index) => {
        if (!select) return;
        const item = order[index];
        const nextValue = item ? item.value : '';
        if (select.value !== nextValue) {
          select.value = nextValue;
          select.dispatchEvent(new Event('change', { bubbles: true }));
        }
      });
    };

    const moveItem = (index, delta) => {
      const nextIndex = index + delta;
      if (nextIndex < 0 || nextIndex >= order.length) return;
      const [item] = order.splice(index, 1);
      order.splice(nextIndex, 0, item);
      renderList();
      updateSelects();
    };

    const renderList = () => {
      list.innerHTML = '';
      order.forEach((item, index) => {
        const row = document.createElement('div');
        row.className = 'sleep-preference-item';

        const label = document.createElement('div');
        label.className = 'sleep-preference-label';
        label.textContent = item.label;

        const position = document.createElement('div');
        position.className = 'sleep-preference-position';
        position.textContent = index < 3 ? `Choice ${index + 1}` : 'Extra';

        const actions = document.createElement('div');
        actions.className = 'sleep-preference-actions';

        const leftButton = document.createElement('button');
        leftButton.type = 'button';
        leftButton.className = 'sleep-preference-button';
        leftButton.textContent = 'Left';
        leftButton.disabled = index === 0;
        leftButton.addEventListener('click', () => moveItem(index, -1));

        const rightButton = document.createElement('button');
        rightButton.type = 'button';
        rightButton.className = 'sleep-preference-button';
        rightButton.textContent = 'Right';
        rightButton.disabled = index === order.length - 1;
        rightButton.addEventListener('click', () => moveItem(index, 1));

        actions.appendChild(leftButton);
        actions.appendChild(rightButton);
        row.appendChild(label);
        row.appendChild(position);
        row.appendChild(actions);
        list.appendChild(row);
      });
    };

    renderList();
    updateSelects();

    const insertBefore = containers.find(container => container && container.parentNode);
    if (insertBefore?.parentNode) {
      insertBefore.parentNode.insertBefore(wrapper, insertBefore);
    } else {
      section.appendChild(wrapper);
    }

    if (Array.isArray(lodgingVisibility?.dependentContainers)) {
      lodgingVisibility.dependentContainers.push(wrapper);
    }
  }

  setupLodgingSectionVisibility(lodgingVisibility) {
    if (!lodgingVisibility) return;
    const { toggleInput, dependentContainers } = lodgingVisibility;
    if (!toggleInput || !dependentContainers || dependentContainers.length === 0) return;

    const updateVisibility = () => {
      const shouldShow = !!toggleInput.checked;
      dependentContainers.forEach(container => {
        if (container.dataset.lodgingAlwaysHidden === 'true') {
          if (!shouldShow) {
            container.classList.add('hidden');
          }
        } else {
          container.classList.toggle('hidden', !shouldShow);
        }
        const inputs = container.querySelectorAll('input, textarea, select');
        inputs.forEach(input => {
          if (!shouldShow) {
            if (!input.disabled) {
              input.dataset.lodgingDisabled = 'true';
              input.disabled = true;
            }
          } else if (input.dataset.lodgingDisabled === 'true') {
            input.disabled = false;
            delete input.dataset.lodgingDisabled;
          }
        });
      });
    };

    toggleInput.addEventListener('change', updateVisibility);
    updateVisibility();
  }

  setupTransportationSectionVisibility(attendanceVisibility) {
    const transportation = attendanceVisibility?.transportation;
    if (!transportation) return;
    const { toggleInput, dependentContainers } = transportation;
    if (!toggleInput || !dependentContainers || dependentContainers.length === 0) return;

    const updateVisibility = () => {
      const shouldShow = !!toggleInput.checked;
      dependentContainers.forEach(container => {
        container.classList.toggle('hidden', !shouldShow);
        const inputs = container.querySelectorAll('input, textarea, select');
        inputs.forEach(input => {
          if (!shouldShow) {
            if (!input.disabled) {
              input.dataset.transportationDisabled = 'true';
              input.disabled = true;
            }
          } else if (input.dataset.transportationDisabled === 'true') {
            input.disabled = false;
            delete input.dataset.transportationDisabled;
          }
        });
      });
    };

    toggleInput.addEventListener('change', updateVisibility);
    updateVisibility();
  }

  isPersonField(fieldName = '') {
    return PERSON_SECTION_FIELDS.includes(fieldName);
  }

  /**
   * Render the event field with friendly name and dates
   */
  getEventDisplayText(attendanceRecord, field) {
    const bundle = this.state.get('attendeeData');
    const eventRecord = bundle?.event;
    const eventName = eventRecord?.fields?.Name;
    const start = eventRecord?.fields?.['Start Date'];
    const end = eventRecord?.fields?.['End Date'];
    if (eventName) {
      const dateParts = [];
      if (start) dateParts.push(`${start}`);
      if (end) dateParts.push(`${end}`);
      return dateParts.length ? `${eventName} (${dateParts.join(' - ')})` : eventName;
    }
    const fallback = attendanceRecord?.fields?.[field.name];
    if (Array.isArray(fallback)) return fallback.join(', ');
    return fallback || 'Unknown event';
  }

  createReadOnlyField(container, labelText, valueText) {
    const fieldContainer = document.createElement('div');
    fieldContainer.className = 'form-field-container';
    const label = document.createElement('label');
    label.className = 'form-field-label';
    label.textContent = labelText;
    fieldContainer.appendChild(label);

    const input = document.createElement('input');
    input.type = 'text';
    input.readOnly = true;
    input.className = 'form-input readonly';
    input.value = valueText || '';
    fieldContainer.appendChild(input);

    container.appendChild(fieldContainer);
  }

  createEditableField(container, labelText, className, valueText, type = 'singleLineText', fieldKey) {
    const fieldContainer = document.createElement('div');
    fieldContainer.className = 'form-field-container';
    const label = document.createElement('label');
    label.className = 'form-field-label';
    label.textContent = labelText;
    fieldContainer.appendChild(label);

    const input = document.createElement(type === 'multilineText' ? 'textarea' : 'input');
    if (type !== 'multilineText') {
      input.type = 'text';
    }
    input.className = className || 'form-input';
    input.id = this.makeFieldId(fieldKey || labelText);
    input.name = input.id;
    input.dataset.personField = fieldKey || labelText;
    input.value = valueText || '';
    fieldContainer.appendChild(input);

    container.appendChild(fieldContainer);
  }

  makeFieldId(name) {
    return name.toLowerCase().replace(/\s+/g, '_');
  }

  formatPersonFieldValue(value) {
    if (value === null || value === undefined) return '';
    if (typeof value === 'string') return value;
    if (Array.isArray(value)) {
      return value.map(item => {
        if (typeof item === 'string') return item;
        if (item && typeof item === 'object') {
          return item.name || item.text || item.label || item.url || '';
        }
        return `${item}`;
      }).filter(Boolean).join(', ');
    }
    if (typeof value === 'object') {
      return value.name || value.text || value.label || value.url || JSON.stringify(value);
    }
    return `${value}`;
  }

  storePersonInitialValues(personRecord) {
    if (!personRecord || !personRecord.fields) return;
    const displayNameId = this.makeFieldId('Display Name');
    this.state.setInitialFieldValue(displayNameId, personRecord.fields['Display Name'] || '');
    const notesId = this.makeFieldId('Notes');
    this.state.setInitialFieldValue(notesId, personRecord.fields['Notes'] || '');
  }


  /**
   * Create a form field
   * @param {Object} field - The field schema
   * @param {Object} data - The attendee data
   * @param {HTMLElement} container - The container element
   */
  async createFormField(field, data, container) {
    // Skip computed fields that can't be edited
    if (this.fieldFactory.getFieldConfig(field).shouldSkip) {
      return;
    }
    
    return await this.fieldFactory.createField(field, data, container);
  }

  /**
   * Store initial values for multi-record fields
   * @param {string} tableName - Name of the table
   * @param {Array} records - Array of record objects
   */
  async storeMultiRecordInitialValues(tableName, records) {
    try {
      // Get the table schema to know what fields are available
      const schema = this.state.get('schema');
      const targetTable = schema.tables.find(table => table.name === tableName);
      if (!targetTable) {
        console.error(`${tableName} table not found in schema`);
        return;
      }

      const initialValues = {};
      
      records.forEach(record => {
        targetTable.fields.forEach(tableField => {
          // Skip computed fields and complex field types (same logic as in UI)
          if (tableField.type === 'formula' || tableField.type === 'lookup' || 
              tableField.type === 'rollup' || tableField.type === 'multipleRecordLinks' ||
              tableField.type === 'singleSelect' || tableField.type === 'multipleSelects') {
            return;
          }
          
          // For Volunteer shifts, skip the uid field since we show it in the title
          if (tableName === 'Volunteer shifts' && tableField.name === 'uid') {
            return;
          }
          
          // Create a unique field name (same as in UI)
          const recordType = tableName.toLowerCase().replace(/\s+/g, '-');
          const fieldName = `${recordType}_${record.id}_${tableField.id}`;
          
          // Get field value
          let fieldValue = record.fields[tableField.name] || record.fields[tableField.id] || '';
          
          // Convert duration from seconds to minutes if this is a duration field
          const isDurationField = tableField.name.toLowerCase().includes('duration');
          if (isDurationField && fieldValue && typeof fieldValue === 'number') {
            fieldValue = Math.round(fieldValue / 60); // Convert seconds to minutes
          }
          
          // Store the initial value based on field type
          if (tableField.type === 'checkbox') {
            initialValues[fieldName] = !!fieldValue; // Convert to boolean
          } else {
            initialValues[fieldName] = fieldValue.toString(); // Ensure string for text comparison
          }
        });
      });
      
      // Store all initial values in state
      const currentInitialValues = this.state.get('initialFieldValues') || {};
      this.state.set('initialFieldValues', { ...currentInitialValues, ...initialValues });
      
    } catch (error) {
      console.error(`Error storing initial values for ${tableName}:`, error);
    }
  }

  /**
   * Populate form data
   * @param {Object} data - The attendee data
   * @param {Array} fields - The field schemas
   */
  populateFormData(attendanceRecord, fields) {
    const data = attendanceRecord?.fields || {};
    const initialValues = {};
    
    fields.forEach(field => {
      const input = document.getElementById(field.id);
      if (!input) return;

      if (field.name === 'Event') {
        return;
      }

      const fieldValue = data[field.name] || data[field.id];
      if (fieldValue !== undefined && fieldValue !== null) {
        this.ui.populateFieldValue(input, field, fieldValue);
        
        // Store initial value for dirty comparison
        const fieldName = input.name || input.id || field.id;
        if (field.type === 'checkbox') {
          initialValues[fieldName] = input.checked;
        } else {
          initialValues[fieldName] = input.value;
        }
      } else {
        // Store empty/default initial values too
        const fieldName = input.name || input.id || field.id;
        if (field.type === 'checkbox') {
          initialValues[fieldName] = false;
        } else {
          initialValues[fieldName] = '';
        }
      }
    });
    
    // Store all initial values in state
    this.state.setAllInitialFieldValues(initialValues);
  }

  /**
   * Handle update record request
   */
  async handleUpdateRecord() {
    const accessKey = this.state.get('accessKey');
    if (!accessKey) {
      this.ui.showAlert('No record loaded');
      return;
    }

    // Use centralized loading manager for consistent state management
    this.loadingManager.startLoading('updateRecord', 'Saving your changes...');

    try {
      // Collect and validate form data
      this.loadingManager.updateProgress('updateRecord', 1, 4, 'Collecting form data...');
      const formData = this.ui.collectFormData();
      const personUpdates = formData.personUpdates || {};
      
      // Extract attendees table schema for validation
      const schema = this.state.get('schema');
      const attendeesTable = schema.tables.find(table => table.name === 'Attendees');
      
      this.loadingManager.updateProgress('updateRecord', 2, 4, 'Validating your data...');
      const validation = DashboardValidator.validateFormData(formData, { fields: attendeesTable.fields });

      if (!validation.isValid) {
        const errorMessages = validation.errors.map(error => `${error.field}: ${error.message}`);
        throw new Error(`Validation failed:\n${errorMessages.join('\n')}`);
      }

      // Sanitize form data
      const sanitizedData = DashboardValidator.sanitizeFormData(validation.data);
      if (personUpdates && Object.keys(personUpdates).length > 0) {
        sanitizedData.personUpdates = personUpdates;
      }
      
      // Execute all updates using the update service
      this.loadingManager.updateProgress('updateRecord', 3, 4, 'Saving your data...');
      const results = await this.updateService.executeUpdates(sanitizedData, accessKey);
      
      // Process results and show feedback
      this.updateService.processResults(results);
      
      // Complete the update operation
      this.loadingManager.stopLoading('updateRecord');

      // Clear alert after 3 seconds
      setTimeout(() => {
        this.ui.showAlert('');
      }, 3000);

    } catch (error) {
      console.error('Error updating record:', error);
      this.ui.showAlert(error.message || 'Failed to save changes', 'error');
      this.loadingManager.stopLoading('updateRecord');
    }
  }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = DashboardController;
} else {
  window.DashboardController = DashboardController;
}
