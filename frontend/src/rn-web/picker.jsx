// @react-native-picker/picker as a <select>.
import { Children } from "react";
import { StyleSheet } from "react-native";

export function Picker({ selectedValue, onValueChange, enabled = true, style, children, testID }) {
  const items = Children.toArray(children).filter(Boolean).map((c) => c.props);
  const s = StyleSheet.flatten(style) || {};
  return (
    <select data-testid={testID} disabled={!enabled} value={selectedValue ?? ""} className="rn-select"
      onChange={(e) => { const i = e.target.selectedIndex; onValueChange?.(items[i]?.value, i); }}
      style={{ height: s.height, width: s.width, flex: s.flex, minWidth: 0 }}>
      {items.map((it, i) => <option key={i} value={it.value ?? ""}>{it.label}</option>)}
    </select>
  );
}
Picker.Item = () => null;
export default Picker;
