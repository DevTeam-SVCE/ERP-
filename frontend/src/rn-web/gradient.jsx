// expo-linear-gradient: a View with a CSS linear-gradient (colours are theme tokens).
import { View } from "react-native";

export function LinearGradient({ colors = [], start, end, style, children, ...p }) {
  const angle = start && end ? Math.round((Math.atan2((end.y ?? 1) - (start.y ?? 0), (end.x ?? 0) - (start.x ?? 0)) * 180) / Math.PI + 90) : 180;
  return <View style={[style, { backgroundImage: `linear-gradient(${angle}deg, ${colors.join(", ")})` }]} {...p}>{children}</View>;
}
export default LinearGradient;
