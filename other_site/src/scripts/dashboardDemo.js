/**
 * Dashboard State Management Demo
 * Shows how to use the centralized state system
 */

// This script demonstrates the state management capabilities
// and can be loaded in the browser console for debugging

window.DashboardStateDemo = {
  
  /**
   * Show current state
   */
  showState() {
    const state = DashboardState.getInstance();
    console.log('=== Current Dashboard State ===');
    console.log('Authentication:', {
      isAuthenticated: state.isAuthenticated(),
      accessKey: state.get('accessKey') ? '****' + state.get('accessKey').slice(-2) : null,
      currentAttendeeId: state.get('currentAttendeeId')
    });
    
    console.log('Dashboard:', {
      isDashboardReady: state.isDashboardReady(),
      hasSchema: !!state.get('schema'),
      hasAttendeeData: !!state.get('attendeeData')
    });
    
    console.log('Loading States:', state.get('loadingStates'));
    console.log('Form State:', state.get('formState'));
    console.log('UI State:', state.get('uiState'));
  },

  /**
   * Subscribe to state changes
   */
  watchState() {
    const state = DashboardState.getInstance();
    
    // Subscribe to all state changes
    const unsubscribe = state.subscribe((newState, key, value) => {
      console.log(`State changed: ${key} =`, value);
    });
    
    console.log('Now watching state changes. Call DashboardStateDemo.stopWatching() to stop.');
    
    // Store unsubscribe function
    this._unsubscribe = unsubscribe;
    
    return unsubscribe;
  },

  /**
   * Stop watching state changes
   */
  stopWatching() {
    if (this._unsubscribe) {
      this._unsubscribe();
      this._unsubscribe = null;
      console.log('Stopped watching state changes.');
    }
  },

  /**
   * Test state management features
   */
  runTests() {
    const state = DashboardState.getInstance();
    
    console.log('=== Testing State Management ===');
    
    // Test subscription system
    let changeCount = 0;
    const unsubscribe = state.subscribe(() => {
      changeCount++;
    });
    
    // Test basic operations
    state.set('testValue', 'hello');
    console.log('Test 1 - Basic set:', state.get('testValue'));
    
    state.update('testValue', (current) => current + ' world');
    console.log('Test 2 - Update function:', state.get('testValue'));
    
    // Test loading states
    state.setLoading('testOperation', true);
    console.log('Test 3 - Loading state:', state.isLoading('testOperation'));
    
    state.setLoading('testOperation', false);
    console.log('Test 4 - Loading cleared:', state.isLoading('testOperation'));
    
    // Test form dirty tracking
    state.setFormDirty('testField', true);
    console.log('Test 5 - Form dirty:', state.isFormDirty('testField'));
    
    state.setFormDirty('testField', false);
    console.log('Test 6 - Form clean:', state.isFormDirty('testField'));
    
    // Test error handling
    state.setError('testOperation', new Error('Test error'), { source: 'demo' });
    console.log('Test 7 - Error set:', state.hasError('testOperation'));
    console.log('Test 8 - Error details:', state.getError('testOperation'));
    
    state.clearError('testOperation');
    console.log('Test 9 - Error cleared:', state.hasError('testOperation'));
    
    // Cleanup
    unsubscribe();
    console.log(`Tests completed. ${changeCount} state changes detected.`);
  },

  /**
   * Test error boundaries
   */
  async testErrorBoundaries() {
    const state = DashboardState.getInstance();
    
    console.log('=== Testing Error Boundaries ===');
    
    // Test successful operation
    try {
      const result = await state.withErrorBoundary('testSuccess', async () => {
        return 'success';
      });
      console.log('Test 1 - Success operation:', result);
    } catch (error) {
      console.error('Unexpected error in success test:', error);
    }
    
    // Test error handling
    try {
      await state.withErrorBoundary('testError', async () => {
        throw new Error('Test error');
      });
    } catch (error) {
      console.log('Test 2 - Error caught correctly:', error.message);
      console.log('Test 3 - Error state set:', state.hasError('testError'));
    }
    
    // Test retry mechanism
    let attemptCount = 0;
    try {
      await state.withRetry('testRetry', async () => {
        attemptCount++;
        if (attemptCount < 3) {
          throw new Error('Retry test error');
        }
        return 'success after retries';
      }, { maxAttempts: 3, delayMs: 100 });
      
      console.log(`Test 4 - Retry succeeded after ${attemptCount} attempts`);
    } catch (error) {
      console.error('Retry test failed:', error);
    }
    
    console.log('Error boundary tests completed');
  },

  /**
   * Simulate various error scenarios
   */
  async simulateErrors() {
    console.log('=== Simulating Error Scenarios ===');
    
    // Simulate network error
    window.dispatchEvent(new CustomEvent('dashboardError', {
      detail: {
        error: new Error('Network timeout'),
        operation: 'fetchData',
        userMessage: 'Network connection failed'
      }
    }));
    
    // Simulate authentication error  
    setTimeout(() => {
      window.dispatchEvent(new CustomEvent('dashboardError', {
        detail: {
          error: new Error('Invalid access key'),
          operation: 'authenticate',
          userMessage: 'Authentication failed'
        }
      }));
    }, 2000);
    
    // Simulate critical error
    setTimeout(() => {
      window.dispatchEvent(new CustomEvent('dashboardCriticalError', {
        detail: {
          error: new Error('System failure'),
          operation: 'systemCheck',
          userMessage: 'Critical system error occurred'
        }
      }));
    }, 4000);
    
    console.log('Error simulation started. Watch for alerts in the UI.');
  },

  /**
   * Test loading states functionality
   */
  async testLoadingStates() {
    console.log('=== Testing Loading States ===');
    
    // Get UI instance (assuming it's available globally or through controller)
    const controller = new DashboardController();
    const ui = controller.ui;
    ui.init();
    
    console.log('Initial state after UI init:');
    console.log('- Inline loading visible:', document.getElementById('loading').classList.contains('show'));
    
    // Test inline loading
    console.log('Test 1 - Inline loading');
    ui.showLoading('Testing inline loading...', 'testInline', 'inline');
    await new Promise(resolve => setTimeout(resolve, 2000));
    ui.hideLoading('testInline', 'inline');
    
    // Test inline loading with different ID
    console.log('Test 2 - Second inline loading');
    ui.showLoading('Testing second inline loading...', 'testInline2', 'inline');
    await new Promise(resolve => setTimeout(resolve, 2000));
    ui.hideLoading('testInline2', 'inline');
    
    // Test button loading
    console.log('Test 3 - Button loading');
    ui.showLoading('Processing...', 'fetchRecord', 'button');
    await new Promise(resolve => setTimeout(resolve, 2000));
    ui.hideLoading('fetchRecord', 'button');
    
    // Test field loading
    console.log('Test 4 - Field loading');
    const testInput = document.createElement('input');
    testInput.id = 'testField';
    testInput.placeholder = 'Test field';
    document.body.appendChild(testInput);
    
    ui.showFieldLoading('testField');
    await new Promise(resolve => setTimeout(resolve, 2000));
    ui.hideFieldLoading('testField');
    
    // Cleanup
    document.body.removeChild(testInput);
    
    console.log('Loading states tests completed');
    console.log('Final state:');
    console.log('- Inline loading visible:', document.getElementById('loading').classList.contains('show'));
  },

  /**
   * Test state management loading operations
   */
  testLoadingStateManagement() {
    const state = DashboardState.getInstance();
    
    console.log('=== Testing Loading State Management ===');
    
    // Test basic loading operations
    state.setLoading('operation1', true, { message: 'Loading data...', type: 'fetch' });
    console.log('Test 1 - Set loading state:', state.isLoading('operation1'));
    console.log('Test 2 - Loading state details:', state.getLoadingState('operation1'));
    
    state.setLoading('operation2', true, { message: 'Saving changes...', type: 'save' });
    console.log('Test 3 - Multiple operations loading:', state.isAnyLoading());
    console.log('Test 4 - All loading operations:', state.getLoadingOperations());
    
    // Clear individual operations
    state.setLoading('operation1', false);
    console.log('Test 5 - After clearing operation1:', state.getLoadingOperations());
    
    // Clear all loading
    state.clearAllLoading();
    console.log('Test 6 - After clearing all:', state.getLoadingOperations());
    
    console.log('Loading state management tests completed');
  },

  /**
   * Simulate realistic loading sequences
   */
  async simulateLoadingSequence() {
    console.log('=== Simulating Realistic Loading Sequence ===');
    
    const controller = new DashboardController();
    const ui = controller.ui;
    ui.init();
    
    try {
      // Simulate the full fetch record flow
      console.log('Starting simulated fetch flow...');
      
      // 1. Initial form loading
      ui.showFormLoading('Loading your information...');
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      // 2. Schema loading
      ui.showLoading('Loading system configuration...', 'schema', 'inline');
      await new Promise(resolve => setTimeout(resolve, 800));
      
      // 3. Attendee data loading
      ui.showLoading('Loading your profile...', 'profile', 'inline');
      await new Promise(resolve => setTimeout(resolve, 1200));
      
      // 4. Building dashboard
      ui.showLoading('Building your dashboard...', 'buildForm', 'inline');
      await new Promise(resolve => setTimeout(resolve, 1500));
      
      // 5. Loading linked records (simulate multiple fields)
      const fields = ['Sessions', 'Applications', 'Volunteer shifts'];
      for (let i = 0; i < fields.length; i++) {
        const field = fields[i];
        ui.showLoading(`Loading your ${field.toLowerCase()}...`, `field-${i}`, 'inline');
        await new Promise(resolve => setTimeout(resolve, 600));
        ui.hideLoading(`field-${i}`, 'inline');
      }
      
      // 6. Complete
      ui.hideFormLoading();
      ui.hideLoading('schema', 'inline');
      ui.hideLoading('profile', 'inline');
      ui.hideLoading('buildForm', 'inline');
      ui.showAlert('Dashboard loaded successfully!', 'success');
      
      console.log('Simulated fetch flow completed');
      
      // Wait a bit, then simulate save flow
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      console.log('Starting simulated save flow...');
      
      // Simulate save sequence
      ui.showLoading('Saving your changes...', 'updateRecord', 'overlay');
      ui.showButtonLoading('updateRecord');
      
      const saveSteps = [
        'Collecting form data...',
        'Validating your data...',
        'Saving your profile information...',
        'Updating your sessions...',
        'Updating your applications...',
        'Saving your volunteer shift preferences...'
      ];
      
      for (const step of saveSteps) {
        ui.showLoadingOverlay(step);
        await new Promise(resolve => setTimeout(resolve, 700));
      }
      
      // Complete save
      ui.hideLoading('updateRecord', 'overlay');
      ui.hideButtonLoading('updateRecord');
      ui.showAlert('All updates completed successfully!', 'success');
      
      console.log('Simulated save flow completed');
      
    } catch (error) {
      console.error('Error in loading simulation:', error);
      ui.hideFormLoading();
      ui.hideLoading('updateRecord', 'overlay');
      ui.hideButtonLoading('updateRecord');
    }
  },

  /**
   * Show helpful tips for using the state management system
   */
  showTips() {
    console.log(`
=== Dashboard State Management Tips ===

1. Basic Operations:
   const state = DashboardState.getInstance();
   state.set('key', value);
   state.get('key');
   state.update('key', (current) => newValue);

2. Computed Properties:
   state.isAuthenticated()    // true if user is logged in
   state.isDashboardReady()   // true if dashboard is built

3. Loading States:
   state.setLoading('operation', true, { message: 'Loading...', type: 'fetch' });
   state.isLoading('operation');
   state.isAnyLoading();
   state.getLoadingOperations();
   state.clearAllLoading();

4. Form State:
   state.setFormDirty('field', true);
   state.isFormDirty('field');

5. Volunteer Shifts:
   state.updateVolunteerShiftsInitialState(setOfIds);
   state.getVolunteerShiftsInitialState();

6. State Watching:
   const unsubscribe = state.subscribe((newState, key, value) => {
     console.log('State changed:', key, value);
   });

7. UI Loading States:
   ui.showLoading(message, operation, type);     // type: 'inline', 'overlay', 'button'
   ui.hideLoading(operation, type);
   ui.showFormLoading(message);                  // Comprehensive form loading
   ui.hideFormLoading();
   ui.showFieldLoading(fieldName);               // Individual field loading
   ui.hideFieldLoading(fieldName);

8. Debugging:
   DashboardStateDemo.showState();              // Show current state
   DashboardStateDemo.watchState();             // Watch changes
   DashboardStateDemo.runTests();               // Test functionality
   DashboardStateDemo.testErrorBoundaries();    // Test error handling
   DashboardStateDemo.simulateErrors();         // Simulate error scenarios
   DashboardStateDemo.testLoadingStates();      // Test loading UI
   DashboardStateDemo.testLoadingStateManagement(); // Test loading state logic
   DashboardStateDemo.simulateLoadingSequence(); // Realistic loading demo

9. Error Boundaries:
   state.withErrorBoundary('operation', asyncFn, 'boundaryName');
   state.withRetry('operation', asyncFn, { maxAttempts: 3 });
   state.setError('operation', error, context);
   state.clearError('operation');
   state.hasError('operation');
`);
  }
};

// Auto-initialize demo when loaded
if (typeof window !== 'undefined') {
  console.log('Dashboard State Management Demo loaded!');
  console.log('Type DashboardStateDemo.showTips() for usage information');
}
