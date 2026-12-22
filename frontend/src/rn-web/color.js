// The `color` package (used by react-native-paper for hover / disabled shades),
// taught to read theme tokens: color("var(--accent)") resolves the token from
// src/theme/theme.css for the current light / dark mode, then parses it.
import Color from "color-original";

const resolve = (v) => {
  if (typeof v !== "string" || !v.trim().startsWith("var(")) return v;
  const name = v.trim().slice(4, -1).split(",")[0].trim();
  const out = typeof document === "undefined" ? "" : getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return out || "transparent";
};

function ThemedColor(value, model) {
  return Color(resolve(value), model);
}
Object.setPrototypeOf(ThemedColor, Color);
Object.assign(ThemedColor, Color);
ThemedColor.prototype = Color.prototype;
export default ThemedColor;
