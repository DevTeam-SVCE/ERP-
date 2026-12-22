// @react-native-community/datetimepicker. The screens show their own web inputs
// (they render this only when Platform.OS !== "web"); kept for completeness.
export default function DateTimePicker({ value, mode = "date", onChange }) {
  const v = value instanceof Date ? value : new Date();
  const str = mode === "time" ? v.toTimeString().slice(0, 5) : v.toISOString().slice(0, 10);
  return <input type={mode === "time" ? "time" : "date"} defaultValue={str} className="rn-select"
    onChange={(e) => { const d = new Date(mode === "time" ? `${v.toISOString().slice(0, 10)}T${e.target.value}` : e.target.value); onChange?.({ type: "set" }, d); }} />;
}
