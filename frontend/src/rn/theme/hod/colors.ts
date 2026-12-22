/**
 * Central color tokens — mirrors the app's design theme.
 * Every component imports from here instead of hard-coding hex strings.
 *
 * `colors` below is the primary design-theme palette (flat tokens).
 * `neutral` and `primaryScale` are supplementary tonal scales derived from
 * the same theme (slate / blue) used where an intermediate shade is needed
 * (hover states, dividers, subtle backgrounds) that the flat token set
 * doesn't cover on its own.
 */

export const colors = {
  primary: 'var(--accent)', // main blue (buttons, links, active nav)
  primaryDark: 'var(--accent-text)',
  primaryLight: 'var(--accent-soft)',
  primarySoft: 'var(--accent-soft)',

  secondary: 'var(--info)', // violet accent — pairs with primary for the brand gradient
  secondaryLight: 'var(--info-bg)',

  background: 'var(--bg)', // page background
  surface: 'var(--card)', // cards, inputs, sidebar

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
  transparent: 'transparent',
  overlay: 'var(--backdrop)',

  // Blue → violet gradient used for the drawer brand panel, login screen and
  // dashboard greeting header — the same identity admin-frontend uses.
  gradientPrimary: ['var(--accent)', 'var(--accent-hover)'] as [string, string],

  // ── Extended accent palette ────────────────────────────────────────────────
  // Kept for role-badge / avatar variety and other multi-hue UI that the flat
  // theme spec above doesn't define. Values already align with the theme's
  // success/warning/danger tones at their 600/100 stops.
  green: {
    50: 'var(--ok-bg)',
    100: 'var(--ok-bg)',
    300: 'var(--ok)',
    400: 'var(--ok)',
    500: 'var(--ok)',
    600: 'var(--ok)',
    800: 'var(--ok)',
    900: 'var(--ok)',
  },
  red: {
    50: 'var(--danger-bg)',
    100: 'var(--danger-bg)',
    400: 'var(--danger)',
    500: 'var(--danger)',
    600: 'var(--danger-text)',
    700: 'var(--danger-text)',
    900: 'var(--danger-text)',
  },
  yellow: {
    50: 'var(--warn-bg)',
    100: 'var(--warn-bg)',
    500: 'var(--warn)',
    600: 'var(--warn)',
    800: 'var(--hot)',
  },
  amber: {
    50: 'var(--warn-bg)',
    100: 'var(--warn-bg)',
    300: 'var(--warn)',
    500: 'var(--hot)',
    600: 'var(--hot)',
    700: 'var(--hot)',
    900: 'var(--hot)',
  },
  orange: {
    50: 'var(--hot-bg)',
    100: 'var(--hot-bg)',
    500: 'var(--hot)',
    600: 'var(--hot)',
    800: 'var(--hot)',
  },
  blue: {
    50: 'var(--accent-soft)',
    100: 'var(--accent-soft)',
    300: 'var(--accent)',
    500: 'var(--accent)',
    600: 'var(--accent-text)',
    700: 'var(--accent-text)',
    800: 'var(--accent-text)',
    900: 'var(--accent-text)',
  },
  purple: {
    50: 'var(--info-bg)',
    100: 'var(--info-bg)',
    300: 'var(--info)',
    400: 'var(--info)',
    500: 'var(--info)',
    600: 'var(--info)',
    800: 'var(--info)',
    900: 'var(--info)',
  },
  violet: {
    500: 'var(--info)',
    600: 'var(--info)',
  },
  pink: {
    50: 'var(--hot-bg)',
    100: 'var(--hot-bg)',
    300: 'var(--hot)',
    500: 'var(--danger)',
    600: 'var(--danger-text)',
    800: 'var(--danger-text)',
    900: 'var(--danger-text)',
  },
  cyan: {
    50: 'var(--info-bg)',
    100: 'var(--info-bg)',
    500: 'var(--info)',
    600: 'var(--info)',
    800: 'var(--info)',
  },
  teal: {
    500: 'var(--info)',
    600: 'var(--info)',
  },
  emerald: {
    500: 'var(--ok)',
    600: 'var(--ok)',
  },
  rose: {
    500: 'var(--danger)',
    600: 'var(--danger-text)',
  },
} as const;

// ── Supplementary neutral (slate) scale ───────────────────────────────────────
// Anchored to the theme: 50 = background, 200 = border, 400 = textMuted,
// 500 = textSecondary, 900 = textPrimary.
export const neutral = {
  50: 'var(--accent-soft)',
  100: 'var(--accent-soft)',
  200: 'var(--accent-soft)',
  300: 'var(--accent)',
  400: 'var(--muted)',
  500: 'var(--muted)',
  600: 'var(--muted)',
  700: 'var(--accent-text)',
  800: 'var(--accent-text)',
  900: 'var(--accent-text)',
  950: 'var(--text)',
} as const;

// ── Supplementary primary (blue) scale ────────────────────────────────────────
// Anchored to the theme: 100 = primaryLight, 700 = primary, 900 = primaryDark.
export const primaryScale = {
  50: 'var(--accent-soft)',
  100: 'var(--accent-soft)',
  200: 'var(--accent-soft)',
  300: 'var(--accent)',
  400: 'var(--accent)',
  500: 'var(--accent)',
  600: 'var(--accent-text)',
  700: 'var(--accent-text)',
  800: 'var(--accent-text)',
  900: 'var(--accent-text)',
} as const;

export type ColorScale = Record<number, string>;

// ── Role badge colors ─────────────────────────────────────────────────────────
export const roleBadgeColors = {
  HOD: {
    bg: colors.purple[100],
    text: colors.purple[800],
  },
  FACULTY: {
    bg: colors.blue[100],
    text: colors.blue[800],
  },
  TIMETABLE_COORDINATOR: {
    bg: colors.green[100],
    text: colors.green[800],
  },
  EXAM_COORDINATOR: {
    bg: colors.orange[100],
    text: colors.orange[800],
  },
  CULTURAL_COORDINATOR: {
    bg: colors.pink[100],
    text: colors.pink[800],
  },
  PLACEMENT_COORDINATOR: {
    bg: colors.cyan[100],
    text: colors.cyan[800],
  },
  DEFAULT: {
    bg: neutral[100],
    text: neutral[800],
  },
} as const;

// ── Avatar background colors (replaces Tailwind bg-* class strings) ───────────
export const avatarColors: string[] = [
  colors.violet[500],
  colors.blue[500],
  colors.emerald[500],
  colors.orange[500],
  colors.pink[500],
  colors.cyan[500],
  colors.rose[500],
  colors.teal[500],
];

// ── Status badge colors ───────────────────────────────────────────────────────
export const statusColors = {
  ACTIVE: {
    bg: colors.successBg,
    text: colors.success,
    dot: colors.success,
  },
  INACTIVE: {
    bg: colors.dangerBg,
    text: colors.danger,
    dot: colors.danger,
  },
  ON_LEAVE: {
    bg: colors.warningBg,
    text: colors.warning,
    dot: colors.warning,
  },
} as const;

// ── Shadow / elevation presets ────────────────────────────────────────────────
export const shadows = {
  card: {
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 3,
  },
  soft: {
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 5,
  },
  glow: {
    shadowColor: primaryScale[500],
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 8,
  },
} as const;

// ── Dark theme ─────────────────────────────────────────────────────────────────
// A parallel semantic palette for page chrome (backgrounds/surfaces/borders/
// text) — NOT a re-derivation of the neutral/primaryScale numeric scales,
// which are used throughout the app with hardcoded lightness assumptions
// (e.g. neutral[900] always means "darkest text") and would be unsafe to
// invert wholesale. Components that want real dark-mode support read this
// via useTheme().colors instead of importing `colors` statically; badge/
// accent colors (roleBadgeColors, avatarColors, the extended hue scales)
// deliberately stay the same in both themes, same as small colored chips
// commonly do in most design systems.
export type ThemeColors = {
  [K in keyof typeof colors]: (typeof colors)[K] extends string ? string : (typeof colors)[K];
};

export const darkColors: ThemeColors = {
  ...colors,
  primary: 'var(--accent)',
  primaryDark: 'var(--accent-text)',
  primaryLight: 'var(--accent-soft)',
  primarySoft: 'var(--accent-soft)',

  secondary: 'var(--info)',
  secondaryLight: 'var(--info-bg)',

  background: 'var(--bg)',
  surface: 'var(--card)',

  border: 'var(--border)',
  borderFocus: 'var(--accent)',

  textPrimary: 'var(--text)',
  textSecondary: 'var(--muted)',
  textMuted: 'var(--muted)',
  placeholder: 'var(--placeholder)',

  successBg: 'var(--ok-bg)',
  warningBg: 'var(--warn-bg)',
  dangerBg: 'var(--danger-bg)',

  overlay: 'var(--backdrop)',
};

export const lightColors: ThemeColors = colors;
