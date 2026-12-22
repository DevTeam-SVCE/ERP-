// HOD: sections of the department (class teacher, workflow status, low
// attendance) and the IA / attendance approvals that reach the HOD.
// GET/PUT /hod-portal/sections*, GET/POST /hod-portal/approvals*.
import { useState } from "react";
import { CheckCircle2, ChevronRight, RotateCcw, Undo2, UserCog } from "lucide-react";
import { api } from "../api/client";
import { Live, NoRecords, fmtDate, useApi } from "../api/live";
import { Button, Card, Modal, PageHead, Select, StatCard, Table, Tabs, Textarea, Toast, useToast } from "../ui/components";
import { WfBadge, errText, pctText } from "./common";

function SectionDetail({ id, onClose, onChanged }) {
  const q = useApi(`/hod-portal/sections/${id}`);
  const fac = useApi("/hod-portal/faculty");
  const [ct, setCt] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const assign = async () => {
    if (!ct) { setErr("Choose a faculty member."); return; }
    setBusy(true); setErr("");
    try { await api.put(`/hod-portal/sections/${id}/class-teacher`, { facultyId: Number(ct) }); q.reload(); onChanged("Class teacher assigned."); }
    catch (e) { setErr(errText(e)); } finally { setBusy(false); }
  };
  return (
    <Modal title={q.data ? `Section ${q.data.section.label}` : "Section"} onClose={onClose} wide actions={<Button variant="ghost" onClick={onClose}>Close</Button>}>
      <Live q={q} what="Loading section…">
        {(d) => (
          <div className="ac-stack">
            <div className="rq-meta">
              <div><small>Academic year</small><b>{d.section.academicYear}</b></div>
              <div><small>Students</small><b>{d.section.students}</b></div>
              <div><small>Class teacher</small><b>{d.classTeacher?.name || d.classTeacher || "Not assigned"}</b></div>
              <div><small>CRs</small><b>{d.crs.length ? d.crs.map((c) => c.name).join(", ") : "None"}</b></div>
            </div>
            <div className="ac-assign">
              <Select label={d.classTeacher ? "Change class teacher" : "Assign a class teacher"} value={ct} onChange={(e) => setCt(e.target.value)} placeholder="Choose faculty…"
                options={(fac.data || []).filter((f) => f.status === "ACTIVE").map((f) => ({ value: f.facultyId, label: `${f.name} (${f.employeeId})` }))} />
              <Button variant="primary" icon={UserCog} disabled={busy || !ct} onClick={assign}>{busy ? "Saving…" : "Assign"}</Button>
            </div>
            {err && <p className="rq-bad" role="alert">{err}</p>}
            <h3 className="rq-h">Subjects</h3>
            <Table rowKey={(s) => s.classId} rows={d.subjects} empty="No subjects for this section."
              columns={[
                { key: "subject", label: "Subject", render: (s) => <span><b>{s.subjectCode}</b><small className="rq-sub">{s.subject}</small></span> },
                { key: "faculty", label: "Teacher" },
                { key: "periods", label: "Periods", num: true, render: (s) => s.periodsConducted },
                { key: "att", label: "Attendance", num: true, render: (s) => pctText(s.attendancePercent) },
                { key: "cie", label: "CIE avg", num: true, render: (s) => (s.cie?.average == null ? "—" : `${s.cie.average} (${s.cie.belowMinimum} below)`) },
                { key: "ia", label: "IA", render: (s) => <WfBadge s={s.iaStatus} /> },
                { key: "attS", label: "Attendance", render: (s) => <WfBadge s={s.attendanceStatus} /> },
              ]} />
            <h3 className="rq-h">Below minimum attendance ({d.lowAttendance.length})</h3>
            <Table rowKey={(s) => s.studentId} rows={d.lowAttendance} empty="No student is below the minimum."
              columns={[
                { key: "name", label: "Student", render: (s) => <span><b>{s.name}</b><small className="rq-sub">{s.usn || s.studentId}</small></span> },
                { key: "percent", label: "Attendance", num: true, render: (s) => pctText(s.percent) },
                { key: "status", label: "Band" },
              ]} />
          </div>
        )}
      </Live>
    </Modal>
  );
}

export function HodSections() {
  const [msg, toast] = useToast(2600);
  const q = useApi("/hod-portal/sections");
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState(null);
  return (
    <div className="ui-page-pad rq">
      <PageHead title="Sections" sub="Every section of your department: class teacher, attendance and the IA / attendance workflow" />
      <Live q={q} what="Loading sections…">
        {(d) => {
          const rows = d.sections.filter((s) => all || s.students > 0);
          const noCt = d.sections.filter((s) => s.students > 0 && !s.classTeacher).length;
          return (
            <>
              {noCt > 0 && <NoRecords>{noCt} section{noCt === 1 ? " has" : "s have"} students but no class teacher. Subject teachers can submit IA and attendance, but nobody can forward them to you until a class teacher is assigned.</NoRecords>}
              <div className="rq-stats">
                <StatCard label="Sections with students" value={d.sections.filter((s) => s.students > 0).length} note={`of ${d.sections.length} · AY ${d.academicYear}`} />
                <StatCard label="Without class teacher" value={noCt} tone={noCt ? "warn" : undefined} />
                <StatCard label="Waiting for you" value={d.sections.filter((s) => s.iaStatus === "submitted_to_hod" || s.attendanceStatus === "submitted_to_hod").length} note="IA or attendance" />
              </div>
              <Card action={<Button size="sm" variant="ghost" onClick={() => setAll(!all)}>{all ? "Only sections with students" : "Show all sections"}</Button>} title="Sections">
                <Table rowKey={(s) => s.sectionId} rows={rows} empty="No sections with students."
                  columns={[
                    { key: "label", label: "Section", render: (s) => <b>{s.label}</b> },
                    { key: "students", label: "Students", num: true },
                    { key: "subjects", label: "Subjects", num: true },
                    { key: "classTeacher", label: "Class teacher", render: (s) => s.classTeacher || <span className="rq-bad">Not assigned</span> },
                    { key: "att", label: "Attendance", num: true, render: (s) => pctText(s.attendancePercent) },
                    { key: "ia", label: "IA", render: (s) => <WfBadge s={s.iaStatus} /> },
                    { key: "attS", label: "Attendance workflow", render: (s) => <WfBadge s={s.attendanceStatus} /> },
                    { key: "open", label: "", render: (s) => <Button size="sm" icon={ChevronRight} onClick={() => setOpen(s.sectionId)}>Open</Button> },
                  ]} />
              </Card>
            </>
          );
        }}
      </Live>
      {open && <SectionDetail id={open} onClose={() => setOpen(null)} onChanged={(m) => { toast(m); q.reload(); }} />}
      <Toast message={msg} />
    </div>
  );
}

function Review({ item, onClose, onDone }) {
  const q = useApi(`/hod-portal/approvals/${item.sectionId}/${item.kind}`);
  const [remarks, setRemarks] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const status = q.data?.section?.status || item.status;
  const post = async (path, body, okMsg) => {
    setBusy(true); setErr("");
    try { await api.post(path, body); onDone(okMsg); } catch (e) { setErr(errText(e)); } finally { setBusy(false); }
  };
  const base = `/hod-portal/approvals/${item.sectionId}/${item.kind}`;
  const actions = (
    <>
      <Button variant="ghost" onClick={onClose}>Close</Button>
      {status === "submitted_to_hod" && <>
        <Button icon={Undo2} disabled={busy} onClick={() => (remarks.trim() ? post(`${base}/decision`, { decision: "return", remarks: remarks.trim() }, "Returned to the class teacher.") : setErr("Add remarks to return it."))}>Return</Button>
        <Button variant="primary" icon={CheckCircle2} disabled={busy} onClick={() => post(`${base}/decision`, { decision: "approve", ...(remarks.trim() ? { remarks: remarks.trim() } : {}) }, "Approved and locked.")}>Approve</Button>
      </>}
      {status === "approved" && <Button icon={RotateCcw} disabled={busy} onClick={() => (remarks.trim().length >= 10 ? post(`${base}/reopen`, { reason: remarks.trim() }, "Reopened.") : setErr("Give a reason of at least 10 characters to reopen."))}>Reopen</Button>}
    </>
  );
  const kindLabel = item.kind === "IA" ? "IA marks" : "Attendance";
  return (
    <Modal title={`${kindLabel} · ${item.label}`} onClose={onClose} wide actions={actions}>
      <Live q={q} what="Loading the section list…">
        {(d) => {
          const codes = d.subjects.map((s) => s.subjectCode);
          const cell = (st, code) => {
            if (item.kind === "IA") { const m = st.marks?.[code]; return m ? <span className={m.belowMinimum ? "rq-bad" : undefined}>{m.cie ?? "—"}</span> : "—"; }
            const a = st.attendance?.[code]; return a ? <span className={a.status !== "OK" && a.percent != null ? "rq-bad" : undefined}>{pctText(a.percent)}</span> : "—";
          };
          return (
            <div className="ac-stack">
              <div className="rq-meta">
                <div><small>Status</small><WfBadge s={d.section.status} /></div>
                <div><small>Class teacher</small><b>{d.section.classTeacher || "–"}</b></div>
                <div><small>Submitted</small><b>{d.section.submittedAt ? fmtDate(d.section.submittedAt) : "–"}</b></div>
                <div><small>Scheme</small><b>{item.kind === "IA" ? `CIE /${d.scheme.cieMax}, min ${d.scheme.minCie}` : `min ${d.scheme.minAttendance}%, condonation ${d.scheme.condonation}%`}</b></div>
              </div>
              <Table rowKey={(s) => s.studentId} rows={d.students} empty="No students."
                columns={[
                  { key: "name", label: "Student", render: (s) => <span><b>{s.name}</b><small className="rq-sub">{s.usn || s.studentId}</small></span> },
                  ...codes.map((c) => ({ key: c, label: item.kind === "IA" ? `${c} CIE` : `${c} %`, num: true, render: (s) => cell(s, c) })),
                ]} />
              {d.history.length > 0 && <>
                <h3 className="rq-h">History</h3>
                <ol className="rq-timeline">{d.history.map((h, i) => (
                  <li key={i} className="rq-step"><span className="rq-dot" aria-hidden /><div><b>{h.action.replace(/_/g, " ").toLowerCase()}</b>{h.subjectCode ? ` · ${h.subjectCode}` : ""}<small>{h.by || "–"} · {fmtDate(h.at)}</small>{h.remarks && <p>“{h.remarks}”</p>}</div></li>
                ))}</ol>
              </>}
              {(status === "submitted_to_hod" || status === "approved") && <Textarea label={status === "approved" ? "Reason to reopen" : "Remarks"} hint={status === "approved" ? "At least 10 characters" : "Required to return"} rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} />}
            </div>
          );
        }}
      </Live>
      {err && <p className="rq-bad" role="alert">{err}</p>}
    </Modal>
  );
}

export function HodApprovals() {
  const [msg, toast] = useToast(2600);
  const [view, setView] = useState("waiting");
  const q = useApi("/hod-portal/approvals", { view });
  const [open, setOpen] = useState(null);
  return (
    <div className="ui-page-pad rq">
      <PageHead title="IA & Attendance Approvals" sub="Sections whose class teacher sent IA marks or attendance to you. Approving locks them." />
      <Card>
        <Tabs value={view} onChange={setView} tabs={[{ value: "waiting", label: "Waiting for you" }, { value: "all", label: "All" }]} />
        <Live q={q} what="Loading approvals…">
          {(rows) => (
            <Table rowKey={(r) => `${r.sectionId}-${r.kind}`} rows={rows} empty={view === "waiting" ? "Nothing is waiting for your approval." : "No section has reached you yet."}
              columns={[
                { key: "label", label: "Section", render: (r) => <b>{r.label}</b> },
                { key: "kind", label: "What", render: (r) => (r.kind === "IA" ? "IA marks" : "Attendance") },
                { key: "classTeacher", label: "Class teacher" },
                { key: "submittedAt", label: "Submitted", render: (r) => fmtDate(r.submittedAt) },
                { key: "status", label: "Status", render: (r) => <WfBadge s={r.status} /> },
                { key: "open", label: "", render: (r) => <Button size="sm" icon={ChevronRight} onClick={() => setOpen(r)}>Review</Button> },
              ]} />
          )}
        </Live>
      </Card>
      {open && <Review item={open} onClose={() => setOpen(null)} onDone={(m) => { setOpen(null); q.reload(); toast(m); }} />}
      <Toast message={msg} />
    </div>
  );
}
