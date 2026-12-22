// react-native-svg: the screens use Svg, G, Circle, Line, Path, Rect, Text as DOM SVG.
import { StyleSheet } from "react-native";

const fix = ({ style, strokeWidth, strokeDasharray, strokeLinecap, fillOpacity, textAnchor, fontSize, fontWeight, origin, rotation, ...p }) => {
  const out = { ...p };
  if (style) out.style = StyleSheet.flatten(style);
  if (strokeWidth != null) out.strokeWidth = strokeWidth;
  if (strokeDasharray != null) out.strokeDasharray = Array.isArray(strokeDasharray) ? strokeDasharray.join(" ") : strokeDasharray;
  if (strokeLinecap) out.strokeLinecap = strokeLinecap;
  if (fillOpacity != null) out.fillOpacity = fillOpacity;
  if (textAnchor) out.textAnchor = textAnchor;
  if (fontSize != null) out.fontSize = Math.max(12, Number(fontSize) || 12);
  if (fontWeight) out.fontWeight = fontWeight;
  if (rotation != null) out.transform = `rotate(${rotation} ${origin || "0 0"})`;
  return out;
};
const el = (Tag) => (props) => <Tag {...fix(props)} />;

const Svg = ({ width, height, viewBox, children, style, ...p }) => (
  <svg width={width} height={height} viewBox={viewBox} style={StyleSheet.flatten(style)} {...fix(p)}>{children}</svg>
);
export default Svg;
export const G = el("g"), Circle = el("circle"), Line = el("line"), Path = el("path"), Rect = el("rect"),
  Polyline = el("polyline"), Polygon = el("polygon"), Ellipse = el("ellipse"), Defs = el("defs"), Stop = el("stop"),
  LinearGradient = el("linearGradient"), TSpan = el("tspan");
export const Text = el("text");
