# Dashboard State Management Implementation

## Overview

The volunteer dashboard has been refactored to use a centralized state management system, replacing scattered global variables with a clean, observable state architecture.

## Architecture

### DashboardState Class (dashboardState.js)
- **Singleton Pattern**: Ensures single source of truth for application state
- **Observable State**: Subscription system for state change notifications
- **Computed Properties**: Derived state values (isAuthenticated, isDashboardReady)
- **Specialized Methods**: Tailored methods for common operations

### Key Features

1. **Centralized State Object**:
   ```javascript
   {
     // Authentication
     accessKey: null,
     currentAttendeeId: null,
     
     // Data
     schema: null,
     attendeeData: null,
     
     // UI State
     isDashboardReady: false,
     loadingStates: {},
     
     // Form State
     formState: {
       dirtyFields: {},
       volunteerShiftsInitialState: null
     },
     
     // UI preferences
     uiState: {
       currentView: 'login'
     }
   }
   ```

2. **Subscription System**:
   ```javascript
   const state = DashboardState.getInstance();
   const unsubscribe = state.subscribe((newState, key, value) => {
     console.log(`State changed: ${key}`, value);
   });
   ```

3. **Computed Properties**:
   ```javascript
   state.isAuthenticated()    // true if accessKey exists
   state.isDashboardReady()   // true if dashboard is built and ready
   ```

## Migration from Global Variables

### Before (Controller):
```javascript
this.state = {
  currentAttendeeId: null,
  schema: null,
  attendeeData: null
};
```

### After (Controller):
```javascript
this.state = DashboardState.getInstance();
this.state.set('currentAttendeeId', attendeeData.id);
this.state.get('schema');
```

### Before (UI):
```javascript
this.state = {
  volunteerShiftsInitialState: null
};
this.state.volunteerShiftsInitialState = new Set(userShiftIds);
```

### After (UI):
```javascript
this.state = DashboardState.getInstance();
this.state.updateVolunteerShiftsInitialState(new Set(userShiftIds));
```

## API Reference

### Basic Operations
- `state.set(key, value)` - Set a state value
- `state.get(key)` - Get a state value
- `state.update(key, updateFn)` - Update using a function

### Loading States
- `state.setLoading(operation, isLoading)` - Set loading state
- `state.isLoading(operation)` - Check loading state

### Form State
- `state.setFormDirty(field, isDirty)` - Mark form field as dirty
- `state.isFormDirty(field)` - Check if form field is dirty

### Volunteer Shifts
- `state.updateVolunteerShiftsInitialState(setOfIds)` - Update initial volunteer shifts
- `state.getVolunteerShiftsInitialState()` - Get initial volunteer shifts state

### Computed Properties
- `state.isAuthenticated()` - Check if user is authenticated
- `state.isDashboardReady()` - Check if dashboard is ready for interaction

## Benefits

1. **Single Source of Truth**: All state is managed in one place
2. **Observability**: Components can react to state changes
3. **Debugging**: Easy to inspect and monitor state changes
4. **Type Safety**: Centralized validation and structure
5. **Memory Management**: Proper cleanup of subscriptions
6. **Developer Experience**: Rich debugging tools and demo utilities

## Development Tools

### Dashboard State Demo (dashboardDemo.js)
Available in development mode only, provides:

- `DashboardStateDemo.showState()` - Display current state
- `DashboardStateDemo.watchState()` - Monitor state changes
- `DashboardStateDemo.runTests()` - Test state management features
- `DashboardStateDemo.showTips()` - Show usage examples

### Browser Console Usage
```javascript
// Get state instance
const state = DashboardState.getInstance();

// Watch all changes
const unsubscribe = state.subscribe(console.log);

// Check authentication
console.log('Authenticated:', state.isAuthenticated());

// Inspect current state
DashboardStateDemo.showState();
```

## Implementation Notes

- State is preserved across component lifecycles
- Subscriptions are automatically cleaned up to prevent memory leaks
- All state mutations go through the centralized system
- Development tools are only loaded in development mode
- The system is backward compatible with existing functionality

## Files Modified

1. **dashboardController.js** - Updated to use centralized state
2. **dashboardUI.js** - Migrated UI state to central system
3. **dashboard.njk** - Added state management script loading
4. **dashboardState.js** - NEW - Central state management system
5. **dashboardDemo.js** - NEW - Development and debugging tools
