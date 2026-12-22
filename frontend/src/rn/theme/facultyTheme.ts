import { MD3LightTheme, MD3DarkTheme, MD3Theme } from 'react-native-paper';
import { onTokens } from './paperTokens';

// Paper's colours and fonts come from the shared theme (theme/paperTokens.ts).
export const lightTheme: MD3Theme = onTokens(MD3LightTheme);
export const darkTheme: MD3Theme = onTokens(MD3DarkTheme);
