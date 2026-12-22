// "Needs your attention" strip on top of the HOD and faculty dashboards:
// live numbers from /hod-portal/dashboard and /faculty-portal/dashboard,
// each one a link to the screen where it is dealt with.
import { useNavigate } from "react-router-dom";
import { AlertTriangle, CheckCheck, ChevronRight, ClipboardList, Inbox, Users } from "lucide-react";
import { useApi, pct } from "../api/live";

function Tile({ icon: Icon, label, value, note, tone, to }) {
  const nav = useNavigate();
  return (
    <button type="button" className={`ov-tile${tone ? ` ov-${tone}` : ""}`} onClick={() => nav(to)}>
      <span className="ov-ic"><Icon size={18} aria-hidden /></span>
      <span className="ov-txt">
        <span className="ov-label">{label}</span>
        <span className="ov-value">{value}</span>
        {note && <span className="ov-note">{note}</span>}
      </span>
      <ChevronRight size={16} className="ov-go" aria-hidden />
    </button>
  );
}

function Strip({ title, children }) {
  return (
    <section className="ov" aria-label={title}>
      <h2 className="ov-h">{title}</h2>
      <div className="ov-row">{children}</div>
    </section>
  );
}

export function HodToday() {
  const q = useApi("/hod-portal/dashboard", undefined, { maxAge: 30000 });
  const d = q.data;
  if (!d) return null;
  const waiting = d.approvals.waitingForMe.length;
  return (
    <Strip title={`Needs your attention · ${d.department.code} · AY ${d.department.academicYear}`}>
      <Tile icon={CheckCheck} label="IA & attendance to approve" value={waiting} note={waiting ? "Sent by class teachers" : `${d.cie.subjectsApproved} of ${d.cie.subjectsTotal} subjects approved`} tone={waiting ? "warn" : undefined} to="/hod/approvals" />
      <Tile icon={Inbox} label="Requests waiting" value={d.requests.pending} note={d.requests.overdue ? `${d.requests.overdue} past due` : "Leave, certificates and more"} tone={d.requests.overdue ? "danger" : d.requests.pending ? "warn" : undefined} to="/hod/requests" />
      <Tile icon={AlertTriangle} label="Below minimum attendance" value={d.attendance.belowMinStudents} note={`Department ${pct(d.attendance.departmentPercent)}`} tone={d.attendance.belowMinStudents ? "danger" : undefined} to="/hod/sections" />
      <Tile icon={ClipboardList} label="Below minimum CIE" value={d.cie.belowMinCie} note={`${d.eligibility.marksPending} students' marks pending`} tone={d.cie.belowMinCie ? "warn" : undefined} to="/hod/sections" />
    </Strip>
  );
}

export function FacultyToday() {
  const q = useApi("/faculty-portal/dashboard", undefined, { maxAge: 30000 });
  const d = q.data;
  if (!d) return null;
  const returned = d.classes.filter((c) => c.iaStatus === "returned_to_subject_teacher" || c.attendanceStatus === "returned_to_subject_teacher").length;
  const toSend = d.classes.filter((c) => ["draft", "reopened", "open", "returned_to_subject_teacher"].includes(c.iaStatus)).length;
  const below = d.classes.reduce((n, c) => n + (c.belowMinCount || 0), 0);
  return (
    <Strip title="Needs your attention">
      <Tile icon={ClipboardList} label="IA marks to send" value={toSend} note={returned ? `${returned} returned to you` : `${d.classes.length} class${d.classes.length === 1 ? "" : "es"} this year`} tone={returned ? "danger" : toSend ? "warn" : undefined} to="/faculty/classes" />
      <Tile icon={AlertTriangle} label="Students below minimum" value={below} note="Attendance, across your classes" tone={below ? "danger" : undefined} to="/faculty/classes" />
      <Tile icon={Inbox} label="Requests waiting" value={d.pendingApprovals} note="As class teacher, mentor or lab in-charge" tone={d.pendingApprovals ? "warn" : undefined} to="/faculty/requests" />
      {d.classTeacher
        ? <Tile icon={Users} label="My section" value={d.classTeacher.map((c) => c.section || c.label).join(", ")} note="You are class teacher" to="/faculty/my-section" />
        : <Tile icon={Users} label="Mentees" value={d.mentees?.count ?? 0} note={d.mentees ? `${d.mentees.atRisk} at risk` : "No mentees assigned"} tone={d.mentees?.atRisk ? "warn" : undefined} to="/faculty/requests" />}
    </Strip>
  );
}
