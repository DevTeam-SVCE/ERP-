import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import { useTheme as useSharedTheme, getTheme } from '../../../theme';
import { lightColors, darkColors, ThemeColors } from '../../theme/hod/colors';

// Replaces the previous zustand-based themeStore.ts with plain React
// Context + AsyncStorage. No non-React consumers exist for theme state
// (unlike auth), so this one needs no outside-React mirror.
const STORAGE_KEY = 'dept-erp-theme'; // same key as before — existing preference carries over

export interface ThemeContextValue {
  isDark: boolean;
  toggleDark: () => void;
  setDark: (value: boolean) => void;
  colors: ThemeColors;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // frontend/: the app-wide light / dark mode (src/theme), shared with every portal
  const [mode, , setMode] = useSharedTheme();
  const isDark = mode === 'dark';
  const setIsDark = useCallback((v) => setMode((typeof v === 'function' ? v(getTheme() === 'dark') : v) ? 'dark' : 'light'), [setMode]);


  const toggleDark = useCallback(() => setIsDark((d) => !d), []);
  const setDark = useCallback((value: boolean) => setIsDark(value), []);

  const value = useMemo<ThemeContextValue>(
    () => ({ isDark, toggleDark, setDark, colors: isDark ? darkColors : lightColors }),
    [isDark, toggleDark, setDark],
  );

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within a <ThemeProvider>');
  return ctx;
}
