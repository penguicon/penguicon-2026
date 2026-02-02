/**
 * Hard-coded volunteer shift data to eliminate API calls
 * This data should be kept in sync with the Volunteer shifts table in Airtable
 */

class DashboardVolunteerShiftConstants {
  /**
   * Get all available volunteer shifts
   * @returns {Array} Array of volunteer shift objects
   */
  static getVolunteerShifts() {
    return [
      {
        id: 'reccSvqwUP3yRmCw6',
        fields: {
          Job: 'Load truck, move in',
          uid: 'Load truck, move in 11am Thur',
          'Start time standard': '11:00 AM',
          'End time standard': '2:00 PM',
          Day: 'Thursday'
        }
      },
      {
        id: 'recxchooyuY7dKj6v', 
        fields: {
          Job: 'Set up',
          uid: 'Set up 1pm Thurs',
          'Start time standard': '1:00 PM',
          'End time standard': '4:00 PM',
          Day: 'Thursday'
        }
      },
      {
        id: 'rec6U3UGs1ppXOchN',
        fields: {
          Job: 'Grocery shop',
          uid: 'Grocery shop 12pm Thur',
          'Start time standard': '12:00 PM',
          'End time standard': '3:00 PM',
          Day: 'Thursday'
        }
      },
      {
        id: 'rec34e2LUo6uq1X32',
        fields: {
          Job: 'Restock',
          uid: 'Restock 3pm Thurs',
          'Start time standard': '3:00 PM',
          'End time standard': '4:00 PM',
          Day: 'Thursday'
        }
      },
      {
        id: 'rec51r30TsBTCpHzH',
        fields: {
          Job: 'Cook',
          uid: 'Cook 4pm Thurs',
          'Start time standard': '4:00 PM',
          'End time standard': '6:00 PM',
          Day: 'Thursday'
        }
      },
      {
        id: 'recNZmDBpEfVOKNdA',
        fields: {
          Job: 'Dishes',
          uid: 'Dishes 7pm Thurs',
          'Start time standard': '7:00 PM',
          'End time standard': '9:00 PM',
          Day: 'Thursday'
        }
      },
      {
        id: 'recdR2C0YhH4N1pkf',
        fields: {
          Job: 'Cook',
          uid: 'Cook 11am Frid',
          'Start time standard': '11:00 AM',
          'End time standard': '1:00 PM',
          Day: 'Friday'
        }
      },
      {
        id: 'recteMLYxltgOVgui',
        fields: {
          Job: 'Dishes',
          uid: 'Dishes 2pm Frida',
          'Start time standard': '2:00 PM',
          'End time standard': '4:00 PM',
          Day: 'Friday'
        }
      },
      {
        id: 'recREYIjpMIKGNQjh',
        fields: {
          Job: 'Restock',
          uid: 'Restock 3pm Frida',
          'Start time standard': '3:00 PM',
          'End time standard': '4:00 PM',
          Day: 'Friday'
        }
      },
      {
        id: 'recOALoL26qsuFeqh',
        fields: {
          Job: 'Cook',
          uid: 'Cook 4pm Satur',
          'Start time standard': '4:00 PM',
          'End time standard': '6:00 PM',
          Day: 'Saturday'
        }
      },
      {
        id: 'recTSta8RbYSmhhem',
        fields: {
          Job: 'Dishes',
          uid: 'Dishes 7pm Satur',
          'Start time standard': '7:00 PM',
          'End time standard': '9:00 PM',
          Day: 'Saturday'
        }
      },
      {
        id: 'recy2wJ12HtONxiBa',
        fields: {
          Job: 'Cook',
          uid: 'Cook 11am Satu',
          'Start time standard': '11:00 AM',
          'End time standard': '1:00 PM',
          Day: 'Saturday'
        }
      },
      {
        id: 'reckcYwjSw4ECD04w',
        fields: {
          Job: 'Dishes',
          uid: 'Dishes 2pm Satur',
          'Start time standard': '2:00 PM',
          'End time standard': '4:00 PM',
          Day: 'Saturday'
        }
      },
      {
        id: 'recB4zIm0vcgZI35R',
        fields: {
          Job: 'Restock',
          uid: 'Restock 3pm Satur',
          'Start time standard': '3:00 PM',
          'End time standard': '4:00 PM',
          Day: 'Saturday'
        }
      },
      {
        id: 'recvJSgroHCaxmz4q',
        fields: {
          Job: 'Cook',
          uid: 'Cook 4pm Satur',
          'Start time standard': '4:00 PM',
          'End time standard': '7:00 PM',
          Day: 'Saturday'
        }
      },
      {
        id: 'reckUIt226mYqF77q',
        fields: {
          Job: 'Dishes',
          uid: 'Dishes 7pm Satur',
          'Start time standard': '7:00 PM',
          'End time standard': '9:00 PM',
          Day: 'Saturday'
        }
      },
      {
        id: 'recv6MMfg6SQgu84w',
        fields: {
          Job: 'Restock',
          uid: 'Restock 11am Sund',
          'Start time standard': '11:00 AM',
          'End time standard': '12:00 PM',
          Day: 'Sunday'
        }
      },
      {
        id: 'recibQzCODWfvOaEw',
        fields: {
          Job: 'Cook',
          uid: 'Cook 11am Sund',
          'Start time standard': '11:00 AM',
          'End time standard': '1:00 PM',
          Day: 'Sunday'
        }
      },
      {
        id: 'recgZIyNg94zR6vF2',
        fields: {
          Job: 'Dishes',
          uid: 'Dishes 1pm Sunda',
          'Start time standard': '1:00 PM',
          'End time standard': '3:00 PM',
          Day: 'Sunday'
        }
      },
      {
        id: 'recN7D31Sc96Y4pOh',
        fields: {
          Job: 'Tear down, pack up',
          uid: 'Tear down, pack up 10am Mond',
          'Start time standard': '10:00 AM',
          'End time standard': '12:00 PM',
          Day: 'Monday'
        }
      },
      {
        id: 'recjXid7eUzzGHaHn',
        fields: {
          Job: 'Load truck, move out',
          uid: 'Load truck, move out 12pm Mond',
          'Start time standard': '12:00 PM',
          'End time standard': '2:00 PM',
          Day: 'Monday'
        }
      }
    ];
  }

  /**
   * Get volunteer shift by ID
   * @param {string} shiftId - The shift ID to find
   * @returns {Object|null} The volunteer shift object or null if not found
   */
  static getVolunteerShiftById(shiftId) {
    return this.getVolunteerShifts().find(shift => shift.id === shiftId) || null;
  }

  /**
   * Format shift label for display
   * @param {Object} shift - The volunteer shift object
   * @returns {string} Formatted label
   */
  static formatShiftLabel(shift) {
    const job = shift.fields.Job || 'Unknown Job';
    const startTime = shift.fields['Start time standard'] || '';
    const day = shift.fields.Day || '';
    
    // Simplify time format: "3:00 PM" becomes "3pm", "11:00 AM" stays "11am", etc.
    let simplifiedTime = startTime;
    if (startTime) {
      simplifiedTime = startTime
        .replace(':00 ', '')  // Remove ":00 " 
        .toLowerCase();       // Make AM/PM lowercase
    }
    
    // Create a clean, human-readable label using job, time, and full day name
    if (simplifiedTime && day) {
      return `${job} ${simplifiedTime} ${day}`;
    } else if (day) {
      return `${job} ${day}`;
    } else {
      return job;
    }
  }
}

// Make it available globally
if (typeof window !== 'undefined') {
  window.DashboardVolunteerShiftConstants = DashboardVolunteerShiftConstants;
}

// Export for Node.js if needed
if (typeof module !== 'undefined' && module.exports) {
  module.exports = DashboardVolunteerShiftConstants;
}
