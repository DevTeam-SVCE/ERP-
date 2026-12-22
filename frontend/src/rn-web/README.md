# rn-web: web stand-ins for the native-only modules the moved screens import

The Admin, HOD and Faculty screens in `src/rn/` were written for React Native
(Expo) and already ran on the web through react-native-web. Vite aliases
`react-native` to `react-native-web` and each module below to the file here
(see `vite.config.js`), so the screens keep their imports unchanged.

| Module | Stand-in |
|---|---|
| `@react-navigation/native` | `navigation.jsx`: `useNavigation`, `useRoute`, `DrawerActions`, `createNavigationContainerRef`, backed by react-router (one URL per screen, params in history state) |
| `react-native-reanimated` | `reanimated.jsx`: `Animated.View` / `Text` and the entering animations as no-ops |
| `react-native-svg` | `svg.jsx`: the same elements as DOM `<svg>` |
| `expo-linear-gradient` | `gradient.jsx`: a View with a CSS linear-gradient |
| `@expo/vector-icons` | `icons.jsx`: MaterialCommunityIcons from the bundled `@mdi/font` |
| `@react-native-async-storage/async-storage` | `storage.js`: localStorage |
| `@react-native-picker/picker` | `picker.jsx`: a `<select>` |
| `@react-native-community/datetimepicker` | `datetimepicker.jsx`: `<input type=date/time>` (the screens use their own web inputs) |
| `expo-document-picker`, `expo-image-picker` | `pickers.js`: a file `<input>` |
| `expo-file-system`, `expo-sharing` | `files.js`: no-ops (the web path downloads with a Blob) |
| `expo-status-bar`, `react-native-gesture-handler` | `noop.jsx` |
| `color` (react-native-paper shades) | `color.js`: resolves `var(--token)` from the live theme, then the real package |
| `@react-native/normalize-colors` (Animated colour blends) | `normalize-colors.js`: same, then the real package |
