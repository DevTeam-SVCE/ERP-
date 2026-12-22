// @ts-nocheck
// One place: react-native-paper's MD3 colours and fonts on the shared theme
// (src/theme/theme.css). The tokens switch with light / dark themselves, so the
// same map serves both Paper themes. Used by adminTheme, hodTheme, facultyTheme.
import { configureFonts } from 'react-native-paper';

const v = (t) => `var(--${t})`;

export const paperColors = {
  primary: v('accent'), onPrimary: v('on-accent'),
  primaryContainer: v('accent-soft'), onPrimaryContainer: v('text'),
  secondary: v('accent-text'), onSecondary: v('on-accent'),
  secondaryContainer: v('accent-soft'), onSecondaryContainer: v('text'),
  tertiary: v('info'), onTertiary: v('card'),
  tertiaryContainer: v('info-bg'), onTertiaryContainer: v('text'),
  error: v('danger-text'), onError: v('on-danger'),
  errorContainer: v('danger-bg'), onErrorContainer: v('danger-text'),
  background: v('bg'), onBackground: v('text'),
  surface: v('card'), onSurface: v('text'),
  surfaceVariant: v('surface-2'), onSurfaceVariant: v('muted'),
  surfaceDisabled: v('surface-2'), onSurfaceDisabled: v('muted'),
  outline: v('border'), outlineVariant: v('border'),
  inverseSurface: v('nav'), inverseOnSurface: v('on-nav'), inversePrimary: v('accent'),
  shadow: v('shadow-color'), scrim: v('backdrop'), backdrop: v('backdrop'),
  elevation: {
    level0: 'transparent', level1: v('card'), level2: v('card'),
    level3: v('card'), level4: v('card'), level5: v('card'),
  },
};

export const paperFonts = configureFonts({ config: { fontFamily: '"Inter Variable", system-ui, sans-serif' } });

/** Paper theme on the shared tokens, keeping the base theme's other settings. */
export const onTokens = (base, extra = {}) => ({
  ...base,
  ...extra,
  colors: { ...base.colors, ...paperColors },
  fonts: paperFonts,
});
