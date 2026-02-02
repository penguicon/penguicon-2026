/**
 * Unified Dashboard Module
 * Integrates all dashboard components with dependency injection
 */

class UnifiedDashboard {
  constructor(config = {}) {
    this.config = {
      enableCaching: true,
      enableEnhancedErrors: true,
      enableDOMManager: true,
      enableFieldFactory: true,
      ...config
    };

    this.components = new Map();
    this.initialized = false;
  }

  /**
   * Initialize the dashboard with all components
   */
  async init() {
    if (this.initialized) {
      console.warn('Dashboard already initialized');
      return;
    }

    try {
      // Initialize core components in dependency order
      await this.initializeComponents();
      
      // Setup component connections
      this.connectComponents();
      
      // Setup event handlers
      this.setupEventHandlers();
      
      this.initialized = true;
      
    } catch (error) {
      console.error('Dashboard initialization failed:', error);
      throw error;
    }
  }

  /**
   * Initialize components with dependency injection
   * @private
   */
  async initializeComponents() {
    // State management (foundation)
    const state = DashboardState.getInstance();
    this.components.set('state', state);

    // DOM management
    if (this.config.enableDOMManager) {
      const domManager = new DashboardDOMManager();
      await domManager.init();
      this.components.set('domManager', domManager);
    }

    // Enhanced API with caching
    const api = this.config.enableCaching 
      ? new EnhancedDashboardAPI()
      : DashboardAPI;
    this.components.set('api', api);

    // UI layer
    const ui = new DashboardUI();
    ui.init();
    this.components.set('ui', ui);

    // Error boundaries
    const errorBoundaries = new DashboardErrorBoundaries(state);
    this.components.set('errorBoundaries', errorBoundaries);

    // Loading manager
    const loadingManager = new DashboardLoadingManager(ui, state);
    this.components.set('loadingManager', loadingManager);

    // Field factory (enhanced or standard)
    const fieldFactory = this.config.enableFieldFactory
      ? new EnhancedDashboardFieldFactory(
          ui, 
          state, 
          errorBoundaries, 
          api, 
          this.components.get('domManager')
        )
      : new DashboardFieldFactory(ui, state, errorBoundaries, api);
    this.components.set('fieldFactory', fieldFactory);

    // Update service
    const updateService = new DashboardUpdateService(state, ui, api);
    this.components.set('updateService', updateService);

    // Main controller
    const controller = new DashboardController();
    // Inject enhanced components
    controller.ui = ui;
    controller.state = state;
    controller.errorBoundaries = errorBoundaries;
    controller.updateService = updateService;
    controller.fieldFactory = fieldFactory;
    controller.loadingManager = loadingManager;
    
    this.components.set('controller', controller);
  }

  /**
   * Connect components for inter-component communication
   * @private
   */
  connectComponents() {
    const state = this.components.get('state');
    const ui = this.components.get('ui');
    const controller = this.components.get('controller');

    // Subscribe UI to state changes
    state.subscribe((newState, key, value, oldValue) => {
      this.handleStateChange(key, value, oldValue);
    });

    // Setup global error handling
    if (this.config.enableEnhancedErrors) {
      this.setupEnhancedErrorHandling();
    }
  }

  /**
   * Handle state changes across components
   * @private
   */
  handleStateChange(key, value, oldValue) {
    const ui = this.components.get('ui');
    
    switch (key) {
      case 'loadingStates':
        // Update UI loading indicators
        this.syncLoadingStates(value, oldValue);
        break;
        
      case 'currentView':
        // Update view state
        ui.switchView(value);
        break;
        
      case 'errors':
        // Handle error state changes
        this.handleErrorStateChange(value);
        break;
    }
  }

  /**
   * Sync loading states between state and UI
   * @private
   */
  syncLoadingStates(newStates, oldStates) {
    const ui = this.components.get('ui');
    
    // Hide operations that are no longer loading
    Object.keys(oldStates || {}).forEach(operation => {
      if (!(operation in newStates)) {
        ui.hideLoading(operation);
      }
    });

    // Show new loading operations
    Object.entries(newStates).forEach(([operation, details]) => {
      if (!(operation in (oldStates || {}))) {
        ui.showLoading(details.message, operation, details.type || 'inline');
      }
    });
  }

  /**
   * Setup enhanced error handling
   * @private
   */
  setupEnhancedErrorHandling() {
    // Global error handler
    window.addEventListener('error', (event) => {
      console.error('Global error:', event.error);
      this.handleGlobalError(event.error);
    });

    // Unhandled promise rejection handler
    window.addEventListener('unhandledrejection', (event) => {
      console.error('Unhandled promise rejection:', event.reason);
      this.handleGlobalError(event.reason);
    });
  }

  /**
   * Handle global errors
   * @private
   */
  handleGlobalError(error) {
    const ui = this.components.get('ui');
    const state = this.components.get('state');
    
    // Log error with context
    state.setError('global', error, {
      url: window.location.href,
      userAgent: navigator.userAgent,
      timestamp: new Date().toISOString()
    });

    // Show user-friendly message
    ui.showAlert('An unexpected error occurred. Please try again.', 'error');
  }

  /**
   * Get a component by name
   * @param {string} name - Component name
   * @returns {Object|null} Component instance
   */
  getComponent(name) {
    return this.components.get(name) || null;
  }

  /**
   * Setup event handlers
   * @private
   */
  setupEventHandlers() {
    // Setup controller initialization
    document.addEventListener('DOMContentLoaded', () => {
      const controller = this.components.get('controller');
      controller.init();
    });
  }

  /**
   * Cleanup and destroy all components
   */
  destroy() {
    // Cleanup in reverse dependency order
    const cleanupOrder = [
      'controller', 'updateService', 'fieldFactory', 
      'loadingManager', 'errorBoundaries', 'ui', 
      'api', 'domManager', 'state'
    ];

    cleanupOrder.forEach(componentName => {
      const component = this.components.get(componentName);
      if (component && typeof component.destroy === 'function') {
        component.destroy();
      }
    });

    this.components.clear();
    this.initialized = false;
  }
}

// Create and export unified instance
const dashboard = new UnifiedDashboard();

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { UnifiedDashboard, dashboard };
} else {
  window.UnifiedDashboard = UnifiedDashboard;
  window.dashboard = dashboard;
}
