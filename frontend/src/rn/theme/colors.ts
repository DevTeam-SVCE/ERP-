// @ts-nocheck
export const lightColors = {
  primary: 'var(--accent)', // main blue (buttons, links, active nav)
  primaryDark: 'var(--accent-text)',
  primaryLight: 'var(--accent-soft)',
  primarySoft: 'var(--accent-soft)',

  secondary: 'var(--info)', // violet accent used for gradients + highlights
  secondaryLight: 'var(--info-bg)',

  background: 'var(--bg)', // page background
  surface: 'var(--card)', // cards, inputs, sidebar
  surfaceAlt: 'var(--surface-2)',

  border: 'var(--border)',
  borderFocus: 'var(--accent)',

  textPrimary: 'var(--text)',
  textSecondary: 'var(--muted)',
  textMuted: 'var(--muted)',
  placeholder: 'var(--placeholder)',

  success: 'var(--ok)',
  successBg: 'var(--ok-bg)',
  warning: 'var(--warn)',
  warningBg: 'var(--warn-bg)',
  danger: 'var(--danger-text)',
  dangerBg: 'var(--danger-bg)',

  white: 'var(--on-accent)',
  black: 'var(--text)',
  overlay: 'var(--backdrop)',

  // Gradient stops used for the sidebar header, login panel and other
  // "hero" surfaces that want a premium, catchy accent. Same in both themes.
  gradientPrimary: ['var(--accent)', 'var(--accent-hover)'],

  // Semantic tint/icon/border triples for color-coded chips (dashboard
  // stat cards, nav icon badges, etc).
  accent: {
    // Icon tiles are neutral in every portal; the accent is kept for buttons, active items and highlights.
    blue:   { bg: 'var(--tile-bg)', icon: 'var(--tile-fg)', border: 'var(--border)' },
    violet: { bg: 'var(--tile-bg)', icon: 'var(--tile-fg)', border: 'var(--border)' },
    teal:   { bg: 'var(--tile-bg)', icon: 'var(--tile-fg)', border: 'var(--border)' },
    amber:  { bg: 'var(--tile-bg)', icon: 'var(--tile-fg)', border: 'var(--border)' },
    rose:   { bg: 'var(--tile-bg)', icon: 'var(--tile-fg)', border: 'var(--border)' },
  },
};

// Real dark theme — every surface gets a dark equivalent, not just the page
// backdrop. Same key set as lightColors so any component that reads
// `colors.xxx` works unchanged once it's wired to pull `colors` from
// useTheme() instead of the static import.
export const darkColors = {
  primary: 'var(--accent)',
  primaryDark: 'var(--accent-text)',
  primaryLight: 'var(--accent-soft)',
  primarySoft: 'var(--accent-soft)',

  secondary: 'var(--info)',
  secondaryLight: 'var(--info-bg)',

  background: 'var(--bg)',
  surface: 'var(--card)',
  surfaceAlt: 'var(--surface-2)',

  border: 'var(--border)',
  borderFocus: 'var(--accent)',

  textPrimary: 'var(--text)',
  textSecondary: 'var(--muted)',
  textMuted: 'var(--muted)',
  placeholder: 'var(--placeholder)',

  success: 'var(--ok)',
  successBg: 'var(--ok-bg)',
  warning: 'var(--warn)',
  warningBg: 'var(--warn-bg)',
  danger: 'var(--danger-text)',
  dangerBg: 'var(--danger-bg)',

  white: 'var(--on-accent)',
  black: 'var(--text)',
  overlay: 'var(--backdrop)',

  gradientPrimary: ['var(--accent)', 'var(--accent-hover)'],

  accent: {
    // Icon tiles are neutral in every portal; the accent is kept for buttons, active items and highlights.
    blue:   { bg: 'var(--tile-bg)', icon: 'var(--tile-fg)', border: 'var(--border)' },
    violet: { bg: 'var(--tile-bg)', icon: 'var(--tile-fg)', border: 'var(--border)' },
    teal:   { bg: 'var(--tile-bg)', icon: 'var(--tile-fg)', border: 'var(--border)' },
    amber:  { bg: 'var(--tile-bg)', icon: 'var(--tile-fg)', border: 'var(--border)' },
    rose:   { bg: 'var(--tile-bg)', icon: 'var(--tile-fg)', border: 'var(--border)' },
  },
};

// Default export stays the light palette — any file still using the old
// `import { colors } from '../theme'` static import keeps working exactly
// as before (just not theme-reactive). Files wired to useTheme() get
// whichever palette matches the current mode.
export const colors = lightColors;

export default colors;

// Role badge colors for faculty/HOD badges
export const roleBadgeColors = {
  HOD:                   { bg: 'var(--info-bg)', text: 'var(--info)' },
  FACULTY:               { bg: 'var(--accent-soft)', text: 'var(--accent-text)' },
  TIMETABLE_COORDINATOR: { bg: 'var(--ok-bg)', text: 'var(--ok)' },
  EXAM_COORDINATOR:      { bg: 'var(--hot-bg)', text: 'var(--hot)' },
  CULTURAL_COORDINATOR:  { bg: 'var(--hot-bg)', text: 'var(--danger-text)' },
  PLACEMENT_COORDINATOR: { bg: 'var(--info-bg)', text: 'var(--info)' },
  DEFAULT:               { bg: 'var(--card)', text: 'var(--text)' },
} as const;

// Status colors for faculty/staff status
export const statusColors = {
  ACTIVE:   { bg: 'var(--ok-bg)', text: 'var(--ok)', dot: 'var(--ok)' },
  INACTIVE: { bg: 'var(--danger-bg)', text: 'var(--danger-text)', dot: 'var(--danger)' },
  ON_LEAVE: { bg: 'var(--warn-bg)', text: 'var(--hot)', dot: 'var(--hot)' },
} as const;

// Avatar colors array
export const avatarColors: string[] = [
  'var(--info)', 'var(--accent)', 'var(--ok)', 'var(--hot)',
  'var(--danger)', 'var(--info)', 'var(--danger)', 'var(--info)',
];

// Primary blue scale (used by faculty/HOD portals)
export const primaryScale = {
  50: 'var(--accent-soft)', 100: 'var(--accent-soft)', 200: 'var(--accent-soft)', 300: 'var(--accent)',
  400: 'var(--accent)', 500: 'var(--accent)', 600: 'var(--accent-text)', 700: 'var(--accent-text)',
  800: 'var(--accent-text)', 900: 'var(--accent-text)', 950: 'var(--accent-text)',
} as const;

// Neutral gray scale
export const neutral = {
  50: 'var(--surface)', 100: 'var(--surface)', 200: 'var(--border)', 300: 'var(--border)',
  400: 'var(--muted)', 500: 'var(--muted)', 600: 'var(--muted)', 700: 'var(--text)',
  800: 'var(--text)', 900: 'var(--text)', 950: 'var(--text)',
} as const;

// ThemeColors type for dark theme support
export type ThemeColors = {
  primary: string;
  primaryDark: string;
  primaryLight: string;
  primarySoft: string;
  secondary: string;
  secondaryLight: string;
  background: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  borderLight: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  success: string;
  successBg: string;
  warning: string;
  warningBg: string;
  danger: string;
  dangerBg: string;
  info: string;
  infoBg: string;
};
