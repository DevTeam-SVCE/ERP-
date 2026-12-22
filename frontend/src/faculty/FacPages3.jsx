import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ChevronLeft, ChevronRight, Eye, EyeOff, Paperclip, Plus, Search, ShieldAlert } from "lucide-react";
import { useApp } from "../store";
import { changePassword } from "../accounts";
import { useFac } from "./FacContext";
import { TODAY_ISO, fmtLong } from "./facData";
import { FcHead, Sel } from "./FacCommon";
import { initials } from "./FacShell";

const SUBJECTS = ["BCS304 – Data Structures", "BCS303 – Operating Systems", "BCS403 – Database Management", "BCS306A – Object Oriented Programming", "BCS305 – Data Structures Lab"];
const SEMS = ["III Semester", "IV Semester", "V Semester", "VI Semester"];
const SECS = ["CSE A", "CSE B", "CSE C"];
const FIRST = ["Aditi", "Akash", "Ananya", "Bharath", "Divya", "Chetan", "Deepa", "Farhan", "Gowri", "Harsha", "Isha", "Jayesh", "Kavita", "Lohith", "Meghana", "Nikhil", "Oviya", "Pranav", "Riya", "Sanjay"];
const LAST = ["Sharma", "Kumar", "S", "R", "N", "Rao", "Nair", "Gowda", "Shetty", "Reddy", "Menon", "Bhat"];

function students(id) {
  return Array.from({ length: 60 }, (_, k) => {
    const i = k + 1;
    const name = i <= 5 ? ["Aditi Sharma", "Akash Kumar", "Ananya S", "Bharath R", "Divya N"][k] : `${FIRST[k % 20]} ${LAST[(k * 7 + Math.floor(k / 20)) % 12]}`;
    const sub = (i * 7 + id * 3) % 10 < 7;
    const ev = sub && i % 3 === 1;
    return { reg: `1SV24CS${String(i).padStart(3, "0")}`, name, status: ev ? "Evaluated" : sub ? "Submitted" : "Pending", date: ev ? "22 Nov 2026" : sub ? "23 Nov 2026" : "—", marks: ev ? ({ 1: 18, 4: 16 }[i] ?? 12 + ((i * 5) % 9)) : null };
  });
}

/* ---------------- form (used on list page and /new, /edit) ---------------- */
function AssignmentForm({ initial, mode = "new", onDone, compact }) {
  const { openModal, setAssignments, log } = useFac();
  const blank = { subject: SUBJECTS[0], sem: "III Semester", sec: "CSE A", title: "", desc: "", file: "", issue: TODAY_ISO, due: "2026-11-30", marks: 20, status: "Draft" };
  const [f, setF] = useState(initial ? { ...initial, status: initial.status === "Active" ? "Published" : initial.status } : blank);
  const [err, setErr] = useState({});
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const validate = (draft) => {
    const e = {};
    if (!f.title.trim()) e.title = "Enter an assignment title.";
    if (!draft) {
      if (!f.desc.trim()) e.desc = "Add a short description.";
      if (f.due < f.issue) e.due = "Deadline must be on or after the issue date.";
      if (!(Number(f.marks) > 0)) e.marks = "Maximum marks must be greater than 0.";
    }
    setErr(e); return Object.keys(e).length === 0;
  };
  const save = (draft) => {
    if (!validate(draft)) return;
    const status = draft ? "Draft" : f.status === "Published" ? "Active" : "Draft";
    const rec = { ...f, marks: Number(f.marks), status, id: initial?.id ?? Date.now() };
    setAssignments((a) => (initial ? a.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...a]));
    log(draft ? "Saved an assignment draft" : initial ? "Edited an assignment" : "Created an assignment", "Assignments", "Assignments");
    const back = () => onDone(rec);
    if (draft) openModal("dialog", { title: "Assignment Draft Saved", text: "Your assignment has been saved as a draft. You can publish it later.", rows: [["Title", rec.title], ["Subject", rec.subject], ["Status", "Draft"]], actions: [{ label: "Continue Editing" }, { label: "Back to Assignments", primary: true, onClick: back }] });
    else openModal("dialog", { title: initial ? "Assignment Updated" : "Assignment Created Successfully", text: initial ? "The assignment changes were saved." : "The assignment has been created for the selected class.", rows: [["Title", rec.title], ["Subject", rec.subject], ["Class", `${rec.sem} · ${rec.sec}`], ["Deadline", fmtLong(rec.due)], ["Status", status]], actions: [{ label: "Done", primary: true, onClick: back }] });
  };
  const attach = () => openModal("attach", { onPick: (v) => set("file", v) });
  const removeFile = () => openModal("dialog", { title: "Remove attachment?", text: "The selected file will be removed from this assignment.", rows: [f.file], actions: [{ label: "Keep file" }, { label: "Remove", danger: true, onClick: () => set("file", "") }] });
  const F = (label, node, e) => (<label className="mfield"><span className="mlabel">{label}</span>{node}{e && <span className="field-error">{e}</span>}</label>);

  return (
    <form className={`fc-form ${compact ? "compact" : ""}`} onSubmit={(e) => { e.preventDefault(); save(false); }} noValidate>
      {F("Subject", <Sel value={f.subject} onChange={(v) => set("subject", v)} options={SUBJECTS} />)}
      <div className="fc-two">{F("Semester", <Sel value={f.sem} onChange={(v) => set("sem", v)} options={SEMS} />)}{F("Section", <Sel value={f.sec} onChange={(v) => set("sec", v)} options={SECS} />)}</div>
      {F("Assignment title", <input className="input" value={f.title} placeholder="e.g. Stacks & Queues — Problem Set 04" onChange={(e) => set("title", e.target.value)} />, err.title)}
      {F("Description", <textarea rows={3} value={f.desc} placeholder="Describe the task and submission instructions" onChange={(e) => set("desc", e.target.value)} />, err.desc)}
      <div className="mfield"><span className="mlabel">Attachment</span>
        <div className="fc-attach"><Paperclip size={14} /><span><b>{f.file || "Choose a file"}</b><small>PDF, DOCX or ZIP · Maximum 10 MB</small></span>
          {f.file ? <button type="button" className="btn" onClick={removeFile}>Remove</button> : <button type="button" className="btn" onClick={attach}>Attach</button>}</div></div>
      <div className="fc-two">{F("Issue date", <input className="input" type="date" value={f.issue} onChange={(e) => set("issue", e.target.value)} />)}{F("Submission deadline", <input className="input" type="date" value={f.due} onChange={(e) => set("due", e.target.value)} />, err.due)}</div>
      <div className="fc-two">{F("Maximum marks", <input className="input" type="number" min="1" value={f.marks} onChange={(e) => set("marks", e.target.value)} />, err.marks)}{F("Assignment status", <Sel value={f.status} onChange={(v) => set("status", v)} options={["Draft", "Published"]} />)}</div>
      <div className="modal-actions"><button type="button" className="btn" onClick={() => save(true)}>Save {mode === "edit" ? "as Draft" : "Draft"}</button><button type="submit" className="btn btn-primary"><Plus size={12} /> {mode === "edit" ? "Save Changes" : "Create New Assignment"}</button></div>
      <small className="faint">* Required fields · This prototype uses prepared sample values; it does not write to PostgreSQL.</small>
    </form>
  );
}

/* ---------------- assignments list ---------------- */
export function Assignments() {
  const { assignments, evals, setEvals, openModal, log } = useFac();
  const nav = useNavigate();
  const [sel, setSel] = useState(assignments[0]?.id);
  const [q, setQ] = useState(""); const [st, setSt] = useState("All submission statuses"); const [page, setPage] = useState(0);
  const cur = assignments.find((a) => a.id === sel) || assignments[0];
  const list = useMemo(() => (cur ? students(cur.id).map((s) => (evals[`${cur.id}|${s.reg}`] != null ? { ...s, status: "Evaluated", marks: evals[`${cur.id}|${s.reg}`], date: s.date === "—" ? "23 Nov 2026" : s.date } : s)) : []), [cur, evals]);
  const shown = list.filter((s) => `${s.reg} ${s.name}`.toLowerCase().includes(q.toLowerCase()) && (st === "All submission statuses" || s.status === st));
  const pages = Math.max(1, Math.ceil(shown.length / 5)); const pg = Math.min(page, pages - 1);
  const rows = shown.slice(pg * 5, pg * 5 + 5);
  const submitted = list.filter((s) => s.status !== "Pending").length;
  const active = assignments.filter((a) => a.status === "Active");
  const overdue = active.filter((a) => a.due < TODAY_ISO).length;
  const extra = active.length - 5;
  const evalRow = (s) => s.status === "Submitted" && openModal("evaluate", { student: [s.reg, s.name], max: cur.marks, onSave: (n) => { setEvals((e) => ({ ...e, [`${cur.id}|${s.reg}`]: n })); log("Reviewed submitted assignments", "Assignments", `Assignments · ${cur.subject.split(" – ")[1]}`); } });

  return (
    <>
      <FcHead title="Assignments" sub="Create, manage and review student assignments." />
      <div className="fc-stats4">
        {[[active.length, "Active Assignments", "Across your assigned classes"], [186 + Math.max(0, extra) * 0, "Submitted Assignments", "Of 240 expected submissions"], [54 + Math.max(0, extra) * 60, "Pending Submissions", `Across ${active.length} active assignments`], [String(overdue).padStart(2, "0"), "Overdue Assignments", "Deadline passed · follow up"]].map(([v, l, s], i) => (
          <div className={`fc-card stat col ${i === 3 && overdue ? "warn" : ""}`} key={l}><small>{l}</small><b>{v}</b><small className="faint">{s}</small></div>))}
      </div>
      <div className="fc-grid-assign">
        <section className="fc-card soft"><div className="fc-card-head tight"><h2>New assignment</h2><span className="tag">DRAFT</span></div>
          <AssignmentForm compact mode="new" onDone={(r) => { setSel(r.id); }} /></section>
        <section className="fc-card soft">
          <div className="fc-card-head tight"><h2>Student submissions</h2>
            <Sel value={String(cur?.id)} onChange={(v) => { setSel(Number(v)); setPage(0); }} options={assignments.map((a) => [String(a.id), a.title])} /></div>
          {cur && (<>
            <div className="fc-assign-info"><div><b>{cur.title} · {cur.sem.replace(" Semester", "")} Semester / {cur.sec}</b><small>Issued {fmtLong(cur.issue)} · Due {fmtLong(cur.due)} · Maximum marks: {cur.marks}</small></div>
              <span className="tag">{cur.status}</span></div>
            <p className="fc-note sm">{submitted} / 60 submitted</p>
            <div className="fc-filters"><label className="fc-find"><Search size={12} /><input placeholder="Search register number or student" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} aria-label="Search submissions" /></label>
              <Sel value={st} onChange={(v) => { setSt(v); setPage(0); }} options={["All submission statuses", "Evaluated", "Submitted", "Pending"]} /></div>
            <div className="lb-tablewrap"><table className="lb-table"><thead><tr>{["Register number", "Student name", "Submission status", "Submission date", "Marks / evaluation"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
              <tbody>{rows.map((s) => (<tr key={s.reg} className={s.status === "Submitted" ? "clickable" : ""} onClick={() => evalRow(s)}><td>{s.reg}</td><td>{s.name}</td><td><span className={`fc-st ${s.status === "Pending" ? "" : "p"}`}>{s.status}</span></td><td>{s.date}</td><td>{s.status === "Evaluated" ? `${s.marks} / ${cur.marks}` : s.status === "Submitted" ? <button className="link">To evaluate</button> : "—"}</td></tr>))}
                {rows.length === 0 && <tr><td colSpan={5} className="muted">No students match your search.</td></tr>}</tbody></table></div>
            <div className="fc-foot"><small>Showing {rows.length} of {shown.length} students</small><small>{submitted} submitted · {60 - submitted} pending</small>
              <span className="fc-pg"><button aria-label="Previous page" disabled={pg === 0} onClick={() => setPage(pg - 1)}><ChevronLeft size={13} /></button><button aria-label="Next page" disabled={pg >= pages - 1} onClick={() => setPage(pg + 1)}><ChevronRight size={13} /></button></span></div>
            <div className="fc-btns left"><button className="btn" onClick={() => nav(`/faculty/assignments/${cur.id}`)}><Eye size={12} /> View details</button><button className="btn" onClick={() => nav(`/faculty/assignments/${cur.id}/edit`)}>Edit assignment</button></div>
          </>)}
        </section>
      </div>
    </>
  );
}

export function AssignmentNew() {
  const nav = useNavigate();
  return (<><FcHead title="Create New Assignment" sub="Create and publish assignments for your assigned students." noDate />
    <section className="fc-card"><h2>Assignment information</h2><p className="muted sm">Complete the details below to prepare your assignment.</p>
      <AssignmentForm mode="new" onDone={() => nav("/faculty/assignments")} /></section></>);
}
export function AssignmentEdit() {
  const { id } = useParams(); const { assignments } = useFac(); const nav = useNavigate();
  const a = assignments.find((x) => String(x.id) === id);
  if (!a) return <p className="muted pad">Assignment not found. <button className="link" onClick={() => nav("/faculty/assignments")}>Back to Assignments</button></p>;
  return (<><FcHead title="Edit Assignment" sub="Update the assignment details and publication status." noDate />
    <section className="fc-card"><AssignmentForm mode="edit" initial={a} onDone={() => nav(`/faculty/assignments/${a.id}`)} /></section></>);
}
export function AssignmentDetails() {
  const { id } = useParams(); const { assignments } = useFac(); const nav = useNavigate();
  const a = assignments.find((x) => String(x.id) === id);
  if (!a) return <p className="muted pad">Assignment not found. <button className="link" onClick={() => nav("/faculty/assignments")}>Back to Assignments</button></p>;
  const D = (l, v) => (<div><small className="fc-cap">{l}</small><b>{v}</b></div>);
  return (<><FcHead title="Assignment Details" sub="Review assignment information and publication status." noDate />
    <div className="fc-grid-att"><section className="fc-card"><div className="fc-card-head"><h2>{a.title}</h2><span className="tag">{a.status.toUpperCase()}</span></div>
      <div className="fc-two">{D("SUBJECT", a.subject)}{D("SEMESTER & SECTION", `${a.sem} · ${a.sec}`)}{D("ISSUE DATE", fmtLong(a.issue))}{D("SUBMISSION DEADLINE", fmtLong(a.due))}{D("MAXIMUM MARKS", `${a.marks} marks`)}</div>
      <small className="fc-cap">DESCRIPTION</small><p>{a.desc}</p>
      <small className="fc-cap">ATTACHMENT</small><p>{a.file || "No file attached"}</p></section>
      <aside className="fc-card"><h2>Assignment actions</h2><p className="muted sm">Manage this assignment or return to the dashboard.</p>
        <button className="btn btn-primary lb-wide" onClick={() => nav(`/faculty/assignments/${a.id}/edit`)}>Edit Assignment</button>
        <button className="btn lb-wide" onClick={() => nav("/faculty/assignments")}>Back to Assignments</button>
        <small className="faint">Sample assignment record shown for prototype navigation.</small></aside></div></>);
}

/* ---------------- Edit profile ---------------- */
export function EditProfile() {
  const { profile, setProfile, openModal, log } = useFac();
  const nav = useNavigate();
  const [f, setF] = useState(profile); const [err, setErr] = useState({});
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const save = (e) => {
    e.preventDefault();
    const er = {};
    if (!f.name.trim()) er.name = "Enter your name.";
    if (!/^\S+@\S+\.\S+$/.test(f.email)) er.email = "Enter a valid email address.";
    setErr(er); if (Object.keys(er).length) return;
    setProfile(f); log("Updated profile information", "Profile & Account", "Profile");
    openModal("dialog", { title: "Profile Updated", text: "Your faculty profile information has been saved.", actions: [{ label: "Back to dashboard", primary: true, onClick: () => nav("/faculty") }] });
  };
  const fld = (label, k, e, ro) => (<label className="mfield"><span className="mlabel">{label}</span><input className="input" value={f[k]} readOnly={ro} onChange={(x) => set(k, x.target.value)} />{e && <span className="field-error">{e}</span>}</label>);
  return (<div className="fc-narrow">
    <button className="link" onClick={() => nav("/faculty")}><ArrowLeft size={12} /> Back to dashboard</button>
    <section className="fc-card"><h1 className="fc-h1">Edit Profile</h1><p className="muted sm">Keep your faculty information accurate and up to date.</p>
      <form onSubmit={save} noValidate>
        <div className="fc-photo"><span className="avatar lg big">{initials(f.name || "A")}</span><span><b>Profile photograph</b><button type="button" className="link" onClick={() => openModal("dialog", { title: "Prototype", text: "Photo upload is not available in this prototype.", actions: [{ label: "OK", primary: true }] })}>Edit Photo · JPG or PNG</button></span></div>
        <h3 className="fc-h3">Profile Information</h3>
        <div className="fc-two">{fld("Faculty Name", "name", err.name)}{fld("Faculty ID", "facId", null, true)}{fld("Designation", "designation")}{fld("Department", "dept")}{fld("Email Address", "email", err.email)}{fld("Phone Number", "phone")}</div>
        <h3 className="fc-h3">Additional Information</h3>
        <div className="fc-two">{fld("Employee ID", "empId", null, true)}{fld("Academic Department", "acadDept")}{fld("Date of Joining", "joined")}</div>
        <div className="modal-actions"><button type="button" className="btn" onClick={() => nav("/faculty")}>Cancel</button><button className="btn btn-primary" type="submit">Save Changes</button></div>
      </form></section></div>);
}

/* ---------------- Change password ---------------- */
// The server's password policy (POST /auth/change-password checks it again).
const RULES = [["8–100 characters", (p) => p.length >= 8 && p.length <= 100], ["At least one letter", (p) => /[A-Za-z]/.test(p)], ["At least one number (0–9)", (p) => /\d/.test(p)]];
export function ChangePassword() {
  const { openModal, log } = useFac();
  const nav = useNavigate();
  const [cur, setCur] = useState(""); const [nw, setNw] = useState(""); const [cf, setCf] = useState("");
  const [show, setShow] = useState({}); const [err, setErr] = useState({});
  const eye = (k) => (<button type="button" className="fc-eye" aria-label={show[k] ? "Hide password" : "Show password"} onClick={() => setShow((s) => ({ ...s, [k]: !s[k] }))}>{show[k] ? <EyeOff size={13} /> : <Eye size={13} />}</button>);
  const pw = (label, k, v, set, e) => (<label className="mfield"><span className="mlabel">{label}</span><span className="fc-pw"><input className="input" type={show[k] ? "text" : "password"} value={v} autoComplete={k === "cur" ? "current-password" : "new-password"} onChange={(x) => set(x.target.value)} />{eye(k)}</span>{e && <span className="field-error">{e}</span>}</label>);
  const [saving, setSaving] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    if (!cur) er.cur = "Enter your current password.";
    if (!RULES.every(([, t]) => t(nw))) er.nw = "New password does not meet all requirements.";
    else if (nw === cur) er.nw = "New password must be different from the current password.";
    if (cf !== nw) er.cf = "Passwords do not match.";
    setErr(er); if (Object.keys(er).length) return;
    setSaving(true);
    try {
      await changePassword(cur, nw);
    } catch (x) {
      const field = Array.isArray(x?.details) && x.details[0]?.field === "currentPassword" ? "cur" : "nw";
      setErr({ [field]: x?.message || "Could not change the password." });
      return;
    } finally {
      setSaving(false);
    }
    log("Changed account password", "Profile & Account", "Account · Security");
    openModal("dialog", { title: "Password Updated", text: "Your password has been changed. Your other sessions were signed out.", actions: [{ label: "Back to dashboard", primary: true, onClick: () => nav("/faculty") }] });
  };
  return (<div className="fc-narrow">
    <button className="link" onClick={() => nav("/faculty")}><ArrowLeft size={12} /> Back to dashboard</button>
    <section className="fc-card"><h1 className="fc-h1">Change Password</h1><p className="muted sm">Choose a strong password to keep your faculty account secure.</p>
      <div className="fc-secure"><ShieldAlert size={15} /><span><b>Account security</b><small>Never share your password. Use a unique password you do not use elsewhere.</small></span></div>
      <form onSubmit={submit} noValidate>
        {pw("Current Password", "cur", cur, setCur, err.cur)}{pw("New Password", "nw", nw, setNw, err.nw)}
        <div className="fc-req"><b>Password requirements</b><ul>{RULES.map(([l, t]) => (<li key={l} className={t(nw) ? "ok" : ""}>{t(nw) ? "✓" : "•"} {l}</li>))}</ul></div>
        {pw("Confirm New Password", "cf", cf, setCf, err.cf)}<small className="faint">Please make sure both new password fields match.</small>
        <div className="modal-actions"><button type="button" className="btn" onClick={() => nav("/faculty")}>Cancel</button><button className="btn btn-primary" type="submit" disabled={saving}>{saving ? "Saving…" : "Update Password"}</button></div>
      </form></section></div>);
}
