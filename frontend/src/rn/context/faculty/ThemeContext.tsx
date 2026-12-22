/**
 * Faculty Portal — ThemeContext
 * Light/dark toggle, persisted to AsyncStorage. Exposes a resolved `colors`
 * palette (light or dark) so components can render real dark-mode UI instead
 * of only flipping the page background.
 * Mirrors hod-portal/src/context/ThemeContext.tsx.
 */

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import { useTheme as useSharedTheme, getTheme } from '../../../theme';
import { lightColors, darkColors, ThemeColors } from '../../theme/faculty/colors';

const STORAGE_KEY = 'faculty-erp-theme-v1';

export interface ThemeContextValue {
  isDark: boolean;
  toggleTheme: () => void;
  colors: ThemeColors;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // frontend/: the app-wide light / dark mode (src/theme), shared with every portal
  const [mode, , setMode] = useSharedTheme();
  const isDark = mode === 'dark';
  const setIsDark = useCallback((v) => setMode((typeof v === 'function' ? v(getTheme() === 'dark') : v) ? 'dark' : 'light'), [setMode]);

  const toggleTheme = useCallback(() => {
    setIsDark((prev) => {
      const next = !prev;
      return next;
    });
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({ isDark, toggleTheme, colors: isDark ? darkColors : lightColors }),
    [isDark, toggleTheme],
  );

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within <ThemeProvider>');
  return ctx;
}
