import React, {createContext, useContext, useEffect, useState} from 'react';
import {currentMonth} from '../lib/date.js';

// Store the selected activity month under a consistent localStorage key.
const STORAGE_KEY = 'ledgerly.activityMonth';
const ActivityMonthContext = createContext(null);

// Check whether a value matches the expected YYYY-MM month format.
function validMonth(value) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(value || ''));
}

// Provide the selected activity month to the rest of the application.
export function ActivityMonthProvider({children}) {
  const [month, setMonthState] = useState(function () {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);

      // Reuse the saved month when it is valid.
      if (validMonth(saved)) {
        return saved;
      }
    } catch {
      // Fall back to the current month when storage is unavailable.
    }
    return currentMonth();
  });

  // Update the shared month only when the new value is valid.
  function setMonth(value) {
    if (!validMonth(value)) {
      return;
    }
    setMonthState(value);
  }

  // Save the selected month so it remains consistent after page refreshes.
  useEffect(function () {
    try {
      window.localStorage.setItem(STORAGE_KEY, month);
    } catch {
      // The in-memory value still keeps pages synchronized for this session.
    }
  }, [month]);

  return (
    <ActivityMonthContext.Provider value={{month, setMonth}}>
      {children}
    </ActivityMonthContext.Provider>
  );
}

// Return the shared activity month context.
export function useActivityMonth() {
  const value = useContext(ActivityMonthContext);

  if (!value) {
    throw new Error('useActivityMonth must be used inside ActivityMonthProvider');
  }

  return value;
}