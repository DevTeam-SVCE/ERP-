// @react-native/normalize-colors (used by react-native-web's Animated to blend
// colours), taught to read theme tokens: "var(--card)" is resolved for the
// current light / dark mode first. Styles themselves keep the var() and switch
// with the theme; Animated values are rebuilt when the mode changes because the
// portals remount their PaperProvider per mode (portals/RnPortal.jsx).
import normalizeColorOriginal from "normalize-colors-original";
import { resolveVar } from "./themeVar";

export default function normalizeColor(color) {
  return normalizeColorOriginal(resolveVar(color));
}
