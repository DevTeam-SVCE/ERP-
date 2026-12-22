// Faculty: my classes (IA marks sheet, submit IA / attendance to the class
// teacher) and, for a class teacher, the section (return a subject, forward
// to the HOD, appoint CRs). GET/PUT/POST /faculty-portal/*.
import { useState } from "react";
import { ChevronRight, Save, Send, Undo2, Users } from "lucide-react";
import { api } from "../api/client";
import { Live, NoRecords, fmtDate, useApi } from "../api/live";
import { Button, Card, Modal, PageHead, StatCard, Table, Textarea, Toast, useToast } from "../ui/components";
import { WfBadge, errText, pctText } from "./common";

const canSubmit = (s) => ["draft", "returned_to_faculty", "reopened"].includes(s || "draft");
// A class teacher can send a subject back while it is with them, or after the HOD returned the section.
const canReturn = (s) => ["submitted_to_class_teacher", "returned_to_class_teacher"].includes(s);

function MarksSheet({ cls, onClose, onSaved }) {
  const q = useApi(`/faculty-portal/classes/${cls.classId}/marks`);
  const [edits, setEdits] = useState({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const d = q.data;
  const max = d?.settings?.iaTestMaxMarks ?? 20;
  const locked = d?.locked;
  const set = (id, k, v) => setEdits((e) => ({ ...e, [id]: { ...(e[id] || {}), [k]: v } }));
  const bad = Object.values(edits).some((r) => Object.values(r).some((v) => v !== "" && (!/^\d+$/.test(v) || Number(v) > max)));
  const save = async () => {
    if (bad) { setErr(`Marks are whole numbers from 0 to ${max}.`); return; }
    const records = Object.entries(edits).map(([studentId, r]) => ({ studentId, ...Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v === "" ? null : Number(v)])) }));
    if (!records.length) { onClose(); return; }
    setBusy(true); setErr("");
    try { await api.put(`/faculty-portal/classes/${cls.classId}/marks`, { records }); setEdits({}); q.reload(); onSaved("IA marks saved."); }
    catch (e) { setErr(errText(e)); } finally { setBusy(false); }
  };
  const val = (s, k) => (edits[s.studentId]?.[k] ?? (s[k] == null ? "" : String(s[k])));
  return (
    <Modal title={`IA marks · ${cls.subjectCode} · ${cls.section}`} onClose={onClose} wide actions={<>
      <Button variant="ghost" onClick={onClose}>Close</Button>
      {!locked && <Button variant="primary" icon={Save} disabled={busy || !Object.keys(edits).length} onClick={save}>{busy ? "Saving…" : `Save${Object.keys(edits).length ? ` (${Object.keys(edits).length})` : ""}`}</Button>}
    </>}>
      <Live q={q} what="Loading marks…">
        {(m) => (
          <div className="ac-stack">
            {locked && <NoRecords>These marks are locked: they were submitted or approved. Ask the class teacher to return them to change anything.</NoRecords>}
            {(() => {
              const need = ["ia1", "ia2", "ia3"].slice(0, m.settings.iaTestsCounted);
              const miss = m.students.filter((s) => need.some((k) => val(s, k) === "")).length;
              return !m.locked && miss > 0 ? <NoRecords>{miss} student{miss === 1 ? " has" : "s have"} {need.map((k) => k.toUpperCase()).join(" / ")} missing. Enter 0 for an absent student: IA can only be sent when every student has these marks.</NoRecords> : null;
            })()}
            <p className="ui-muted rq-small">Each IA test is out of {max}; the best {m.settings.iaTestsCounted} count, scaled to {m.settings.iaScaledMax}. CIE is out of {m.settings.cieMax}, minimum {m.settings.minCie}.</p>
            <Table rowKey={(s) => s.studentId} rows={m.students}
              columns={[
                { key: "name", label: "Student", render: (s) => <span><b>{s.name}</b><small className="rq-sub">{s.usn || s.studentId}</small></span> },
                ...["ia1", "ia2", "ia3"].map((k) => ({ key: k, label: k.toUpperCase(), render: (s) => (locked ? (s[k] ?? "—") : (
                  <input className="ui-input ac-mark" inputMode="numeric" aria-label={`${k} for ${s.name}`} value={val(s, k)} onChange={(e) => set(s.studentId, k, e.target.value.trim())} />
                )) })),
                { key: "iaScaled", label: "IA scaled", num: true, render: (s) => s.iaScaled ?? "—" },
                { key: "assignmentScaled", label: "Assignments", num: true, render: (s) => s.assignmentScaled ?? "—" },
                { key: "cie", label: "CIE", num: true, render: (s) => <span className={s.belowMinimum ? "rq-bad" : undefined}>{s.cie ?? "—"}</span> },
              ]} />
          </div>
        )}
      </Live>
      {err && <p className="rq-bad" role="alert">{err}</p>}
    </Modal>
  );
}

export function FacultyClasses() {
  const [msg, toast] = useToast(2600);
  const q = useApi("/faculty-portal/classes");
  const [sheet, setSheet] = useState(null);
  const [busy, setBusy] = useState("");
  const submit = async (c, kind) => {
    setBusy(`${c.classId}${kind}`);
    try { await api.post(`/faculty-portal/classes/${c.classId}/submit`, { kind }); q.reload(); toast(`${kind === "IA" ? "IA marks" : "Attendance"} sent to the class teacher.`); }
    catch (e) { toast(errText(e)); } finally { setBusy(""); }
  };
  return (
    <div className="ui-page-pad rq">
      <PageHead title="IA Marks & Submission" sub="For each subject you teach: enter IA marks, then send IA and attendance to the class teacher" />
      <Live q={q} what="Loading your classes…">
        {(d) => (
          <>
            <div className="rq-stats">
              <StatCard label="Classes" value={d.classes.length} note={`AY ${d.academicYear}`} />
              <StatCard label="Students below minimum" value={d.classes.reduce((n, c) => n + (c.belowMinCount || 0), 0)} note="Attendance, across your classes" />
              <StatCard label="Returned to you" value={d.classes.filter((c) => c.iaStatus === "returned_to_faculty" || c.attendanceStatus === "returned_to_faculty").length} tone="warn" />
            </div>
            <Card title="Classes">
              <Table rowKey={(c) => c.classId} rows={d.classes} empty="You have no classes this year."
                columns={[
                  { key: "subject", label: "Subject", render: (c) => <span><b>{c.subjectCode}</b><small className="rq-sub">{c.subject}</small></span> },
                  { key: "section", label: "Section" },
                  { key: "students", label: "Students", num: true },
                  { key: "att", label: "Attendance", num: true, render: (c) => `${pctText(c.attendancePercent)} · ${c.periodsConducted} periods` },
                  { key: "ia", label: "IA", render: (c) => <span><WfBadge s={c.iaStatus} />{c.returnedRemarks ? <small className="rq-sub">“{c.returnedRemarks}”</small> : null}</span> },
                  { key: "attS", label: "Attendance", render: (c) => <WfBadge s={c.attendanceStatus} /> },
                  { key: "act", label: "", render: (c) => (
                    <span className="ac-actions">
                      <Button size="sm" onClick={() => setSheet(c)}>IA marks</Button>
                      {canSubmit(c.iaStatus) && <Button size="sm" icon={Send} disabled={!!busy} onClick={() => submit(c, "IA")}>Send IA</Button>}
                      {canSubmit(c.attendanceStatus) && <Button size="sm" icon={Send} disabled={!!busy} onClick={() => submit(c, "ATTENDANCE")}>Send attendance</Button>}
                    </span>
                  ) },
                ]} />
              <p className="ui-muted rq-small">Take attendance on the Attendance screen. Sending locks your entries until the class teacher returns them.</p>
            </Card>
          </>
        )}
      </Live>
      {sheet && <MarksSheet cls={sheet} onClose={() => setSheet(null)} onSaved={(m) => { toast(m); q.reload(); }} />}
      <Toast message={msg} />
    </div>
  );
}

function CrPicker({ sectionId, current, onClose, onSaved }) {
  const q = useApi("/faculty-portal/class-teacher/students", sectionId ? { sectionId } : undefined);
  const [sel, setSel] = useState(() => new Set(current.map((c) => c.studentId)));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const toggle = (id) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const save = async () => {
    setBusy(true); setErr("");
    try { await api.put("/faculty-portal/class-teacher/crs", { studentIds: [...sel], ...(sectionId ? { sectionId } : {}) }); onSaved("Class representatives saved."); }
    catch (e) { setErr(errText(e)); } finally { setBusy(false); }
  };
  return (
    <Modal title="Class representatives" onClose={onClose} wide actions={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save"}</Button></>}>
      <p className="ui-muted rq-small">Tick the students who should be CR. Others lose the role; everyone affected is notified.</p>
      <Live q={q} what="Loading students…">
        {(rows) => (
          <Table rowKey={(s) => s.studentId} rows={rows.filter((s) => s.status === "Enrolled")}
            columns={[
              { key: "pick", label: "CR", render: (s) => <input type="checkbox" checked={sel.has(s.studentId)} onChange={() => toggle(s.studentId)} aria-label={`CR: ${s.name}`} /> },
              { key: "name", label: "Student", render: (s) => <span><b>{s.name}</b><small className="rq-sub">{s.usn || s.studentId}</small></span> },
              { key: "att", label: "Attendance", num: true, render: (s) => `${pctText(s.attendancePercent)} · ${s.attendanceStatus}` },
              { key: "mentor", label: "Mentor", render: (s) => s.mentor || "–" },
            ]} />
        )}
      </Live>
      {err && <p className="rq-bad" role="alert">{err}</p>}
    </Modal>
  );
}

export function ClassTeacherSection() {
  const [msg, toast] = useToast(2600);
  const q = useApi("/faculty-portal/class-teacher/section");
  const [ret, setRet] = useState(null);
  const [remarks, setRemarks] = useState("");
  const [crs, setCrs] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const post = async (path, body, ok) => {
    setBusy(true); setErr("");
    try { await api.post(path, body); setRet(null); setRemarks(""); q.reload(); toast(ok); } catch (e) { setErr(errText(e)); toast(errText(e)); } finally { setBusy(false); }
  };
  if (q.error && (q.error.status === 403 || q.error.status === 404)) {
    return <div className="ui-page-pad rq"><PageHead title="My Section" sub="Class teacher tools" /><NoRecords>You are not a class teacher this year. Your HOD assigns class teachers in the HOD portal (Sections).</NoRecords></div>;
  }
  return (
    <div className="ui-page-pad rq">
      <PageHead title="My Section" sub="As class teacher: check every subject, return one for changes, and send the section to the HOD" />
      <Live q={q} what="Loading your section…">
        {(d) => (
          <>
            <div className="rq-stats">
              {["IA", "ATTENDANCE"].map((k) => {
                const w = d.workflows[k];
                return (
                  <div key={k} className="ui-card ui-stat">
                    <span className="ui-stat-label">{k === "IA" ? "IA marks" : "Attendance"} · {d.section.label}</span>
                    <span><WfBadge s={w.status} /></span>
                    <span className="ui-stat-note">{
                      w.status === "submitted_to_hod" ? `Sent to the HOD${w.submittedToHodAt ? ` on ${fmtDate(w.submittedToHodAt)}` : ""}.`
                        : w.status === "approved" ? `Approved by the HOD${w.decidedAt ? ` on ${fmtDate(w.decidedAt)}` : ""}. Locked.`
                        : w.canForward ? (w.status === "returned_to_class_teacher" ? `Returned by the HOD: “${w.remarks || "see history"}”. Fix or return a subject, then send again.` : "Every subject is in. Ready for the HOD.")
                        : "Waiting for subject teachers."
                    }</span>
                    {w.canForward && <Button size="sm" variant="primary" icon={Send} disabled={busy} onClick={() => post("/faculty-portal/class-teacher/forward", { kind: k, sectionId: d.section.sectionId }, `${k === "IA" ? "IA marks" : "Attendance"} sent to the HOD.`)}>Send to HOD</Button>}
                  </div>
                );
              })}
              <StatCard label="Requests waiting" value={d.pendingRequests ?? 0} note="See Requests" />
            </div>
            <Card title="Subjects" sub={`AY ${d.section.academicYear}`}>
              <Table rowKey={(s) => s.classId} rows={d.subjects} empty="No subjects."
                columns={[
                  { key: "subject", label: "Subject", render: (s) => <span><b>{s.subjectCode}</b><small className="rq-sub">{s.subject}</small></span> },
                  { key: "teacher", label: "Teacher" },
                  { key: "ia", label: "IA", render: (s) => <span><WfBadge s={s.ia.status} />{s.ia.submittedAt ? <small className="rq-sub">{fmtDate(s.ia.submittedAt)}</small> : null}</span> },
                  { key: "att", label: "Attendance", render: (s) => <WfBadge s={s.attendance.status} /> },
                  { key: "ret", label: "", render: (s) => (
                    <span className="ac-actions">
                      {canReturn(s.ia.status) && <Button size="sm" icon={Undo2} onClick={() => setRet({ s, kind: "IA" })}>Return IA</Button>}
                      {canReturn(s.attendance.status) && <Button size="sm" icon={Undo2} onClick={() => setRet({ s, kind: "ATTENDANCE" })}>Return attendance</Button>}
                    </span>
                  ) },
                ]} />
            </Card>
            <Card title="Class representatives" action={<Button size="sm" icon={Users} onClick={() => setCrs(true)}>Change CRs</Button>}>
              {d.crs.length ? <ul className="ac-list">{d.crs.map((c) => <li key={c.studentId}><b>{c.name}</b> <small className="ui-muted">since {fmtDate(c.since)}</small></li>)}</ul> : <p className="ui-muted">No CR appointed.</p>}
            </Card>
            {crs && <CrPicker sectionId={d.section.sectionId} current={d.crs} onClose={() => setCrs(false)} onSaved={(m) => { setCrs(false); q.reload(); toast(m); }} />}
          </>
        )}
      </Live>
      {ret && (
        <Modal title={`Return ${ret.kind === "IA" ? "IA marks" : "attendance"} · ${ret.s.subjectCode}`} onClose={() => setRet(null)} actions={<>
          <Button variant="ghost" onClick={() => setRet(null)}>Cancel</Button>
          <Button variant="primary" disabled={busy} onClick={() => (remarks.trim().length >= 3 ? post(`/faculty-portal/class-teacher/subjects/${ret.s.classId}/return`, { kind: ret.kind, remarks: remarks.trim() }, `Returned to ${ret.s.teacher}.`) : setErr("Say what needs changing (at least 3 characters)."))}>Return</Button>
        </>}>
          <Textarea label="What needs changing" rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
          {err && <p className="rq-bad" role="alert">{err}</p>}
        </Modal>
      )}
      <Toast message={msg} />
    </div>
  );
}
