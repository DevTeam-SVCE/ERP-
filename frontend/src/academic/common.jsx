// Shared bits of the academic workflow screens (IA marks and attendance:
// subject teacher -> class teacher -> HOD).
import { Badge } from "../ui/components";

const WF = {
  open: ["Not started", undefined], draft: ["Draft", undefined],
  submitted_to_class_teacher: ["With class teacher", "info"], returned_to_faculty: ["Returned to teacher", "danger"],
  submitted_to_hod: ["With HOD", "warn"], returned_to_class_teacher: ["Returned by HOD", "danger"],
  approved: ["Approved", "ok"], reopened: ["Reopened", "hot"],
};
export const WfBadge = ({ s }) => { const [l, t] = WF[s] || [String(s || "–").replace(/_/g, " "), undefined]; return <Badge tone={t}>{l}</Badge>; };
export const wfLabel = (s) => (WF[s] || [String(s || "–").replace(/_/g, " ")])[0];
export const pctText = (v) => (v == null ? "—" : `${Math.round(v * 10) / 10}%`);
// The server's reason: field messages for a validation error, else its message.
export const errText = (e) => {
  const d = e?.details;
  if (Array.isArray(d) && d.length && d.every((x) => x?.message)) return d.map((x) => x.message).join(" ");
  return e?.message || "Could not save.";
};
