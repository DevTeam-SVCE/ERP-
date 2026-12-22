// @ts-nocheck
import { MD3LightTheme, MD3DarkTheme } from 'react-native-paper';
import colors, { lightColors, darkColors } from './colors';
import typography from './typography';
import { spacing, radius } from './spacing';
import shadows from './shadows';
import { onTokens } from './paperTokens';  // Paper's colours and fonts: the shared theme

export const paperTheme = onTokens(MD3LightTheme, { roundness: radius.md });

// react-native-paper's own chrome (Dialog, Modal, Snackbar, Menu) reads the
// PaperProvider theme directly — it doesn't know about our ThemeContext. So
// dark mode needs a matching MD3 dark theme, picked at the App root based on
// isDark, or every Dialog/Snackbar in the app would stay light regardless of
// the toggle.
export const paperDarkTheme = onTokens(MD3DarkTheme, { roundness: radius.md });

export const theme = {
  colors, typography, spacing, radius, shadows,
};

export {
  colors, typography, spacing, radius, shadows,
};

export default theme;
