// @expo/vector-icons MaterialCommunityIcons, from the bundled @mdi/font
// (same Material Design Icons set). Also used as react-native-paper's icon.
import "@mdi/font/css/materialdesignicons.css";
import { StyleSheet } from "react-native";

export function MaterialCommunityIcons({ name, size = 20, color, style, testID }) {
  const s = StyleSheet.flatten(style) || {};
  return (
    <span aria-hidden="true" data-testid={testID} className={`mdi mdi-${name}`}
      style={{ fontSize: size, lineHeight: `${size}px`, width: size, height: size, display: "inline-flex", alignItems: "center", justifyContent: "center", color: color || s.color || "currentColor", flexShrink: 0, ...pick(s) }} />
  );
}
const pick = (s) => {
  const o = {};
  ["margin", "marginLeft", "marginRight", "marginTop", "marginBottom", "marginHorizontal", "marginVertical", "position", "top", "left", "right", "bottom", "opacity", "transform", "alignSelf"].forEach((k) => {
    if (s[k] == null) return;
    if (k === "marginHorizontal") { o.marginLeft = s[k]; o.marginRight = s[k]; } else if (k === "marginVertical") { o.marginTop = s[k]; o.marginBottom = s[k]; } else if (k === "transform" && Array.isArray(s[k])) { /* RN transform array: ignore */ } else o[k] = s[k];
  });
  return o;
};
MaterialCommunityIcons.glyphMap = new Proxy({}, { get: () => 1, has: () => true });
export const MaterialIcons = MaterialCommunityIcons;
export const Ionicons = MaterialCommunityIcons;
export default { MaterialCommunityIcons };

/** react-native-paper settings.icon */
export const paperIcon = ({ name, size, color, direction, testID }) => (
  <MaterialCommunityIcons name={name} size={size} color={color} testID={testID} style={direction === "rtl" ? { transform: [{ scaleX: -1 }] } : undefined} />
);
