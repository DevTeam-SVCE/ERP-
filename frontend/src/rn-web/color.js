// The `color` package (used by react-native-paper for hover / disabled shades),
// taught to read theme tokens: color("var(--accent)") resolves the token from
// src/theme/theme.css for the current light / dark mode, then parses it.
import Color from "color-original";
import { resolveVar as resolve } from "./themeVar";

function ThemedColor(value, model) {
  return Color(resolve(value), model);
}
Object.setPrototypeOf(ThemedColor, Color);
Object.assign(ThemedColor, Color);
ThemedColor.prototype = Color.prototype;
export default ThemedColor;
