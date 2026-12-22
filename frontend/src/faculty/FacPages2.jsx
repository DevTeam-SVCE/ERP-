import { useEffect, useState } from "react";
import { Calendar, CheckCircle2, ClipboardList, Users, Percent, XCircle, Check, Info, Download } from "lucide-react";
import { useFac, attKey } from "./FacContext";
import { ATT_SUBJECTS, CATEGORIES, CAT_OF, IA_3A_ROSTER, ORD, TODAY_ISO, findAlloc, fmtLong } from "./facData";
import { FcHead, Ring, Sel } from "./FacCommon";

const pct = (p, t) => (t ? Math.round((p / t) * 1000) / 10 : 0);
const subjOptions = ATT_SUBJECTS.map(([c, n]) => [c, `${c} · ${n}`]);

/* shared class picker (semester / section / subject) */
function usePicker() {
  const [sem, setSem] = useState(3);
  const [sec, setSec] = useState("A");
  const [subj, setSubj] = useState("BCS304");
  const alloc = findAlloc(sem, sec);
  const pick = (s, c) => { const a = findAlloc(s, c); setSem(s); setSec(c); if (a) setSubj(a.code); };
  return { sem, sec, subj, alloc, setSubj, setSem: (v) => pick(Number(v), sec), setSec: (v) => pick(sem, v), pick };
}
const SEMS = Array.from({ length: 8 }, (_, i) => [String(i + 1), `${ORD[i]} Semester`]);
const Empty = ({ title, lines }) => (
  <div className="fc-empty big"><span className="fc-ico big"><ClipboardList size={16} /></span><b>{title}</b>{lines.map((l) => <p key={l} className="muted sm">{l}</p>)}</div>
);

/* ---------------- Attendance ---------------- */
export function Attendance() {
  const { att, setAtt, openModal, log, now } = useFac();
  const pk = usePicker();
  const [date, setDate] = useState(TODAY_ISO);
  useEffect(() => { if (pk.alloc) setDate(pk.alloc.date); }, [pk.sem, pk.sec]); // eslint-disable-line
  const { alloc } = pk;
  const key = alloc ? attKey(alloc.sem, alloc.sec, date) : "";
  const rec = att[key];
  const marks = rec?.marks || [];
  const present = marks.filter((m) => m === "P").length, absent = marks.filter((m) => m === "A").length;
  const total = alloc ? alloc.students.length : 0, unmarked = total - present - absent;
  const percent = pct(present, total);
  const locked = !!rec?.submitted;
  const label = alloc ? `${ORD[alloc.sem - 1]} Semester · Section ${alloc.sec}` : "";
  const subjName = alloc ? `${alloc.code} · ${alloc.name}` : "";
  const rowsInfo = [["Semester", `${ORD[pk.sem - 1]} Semester`], ["Section", pk.sec], ["Subject", subjName], ["Attendance date", fmtLong(date)], ["Total", `${total} · Present: ${present} · Absent: ${absent}`], ["Attendance percentage", `${percent}%`]];

  const set = (i, v) => !locked && setAtt((a) => ({ ...a, [key]: { ...a[key], marks: a[key].marks.map((m, j) => (j === i ? v : m)) } }));
  const markAll = () => !locked && setAtt((a) => ({ ...a, [key]: { ...a[key], marks: a[key].marks.map(() => "P") } }));
  const start = () => setAtt((a) => ({ ...a, [key]: { marks: alloc.students.map(() => null), saved: null, submitted: null } }));
  const stamp = () => `${fmtLong(date)} · ${now()}`;
  const stats = `${present} Present · ${absent} Absent · ${percent}%`;
  const classTag = alloc ? `${alloc.sem}${alloc.sec}` : "";

  const viewDetails = (r) => openModal("dialog", { title: "Submission Details", text: "Demo submission record · Finalized", rows: [["Reference", r.id], ["Status", "Submitted"], label, ["Subject", subjName], ["Attendance date", fmtLong(date)], stats], actions: [{ label: "Close", primary: true }] });
  const doSave = () => {
    setAtt((a) => ({ ...a, [key]: { ...a[key], saved: { at: stamp() } } }));
    log(`Updated attendance for ${classTag}`, "Attendance", `Attendance · Class ${classTag}`);
    openModal("dialog", { title: "Attendance Saved Successfully!", text: "Your attendance has been saved as a draft. This is not a final submission.", rows: [["Saved", stamp()], label, ["Subject", subjName], stats], actions: [{ label: "Continue Editing" }, { label: "View Attendance", primary: true }] });
  };
  const doSubmit = () => {
    const r = { id: `SVCE-ATT-2026-${date.slice(5, 7)}${date.slice(8, 10)}-00${alloc.sem}`, at: stamp() };
    setAtt((a) => ({ ...a, [key]: { ...a[key], submitted: r } }));
    log(`Submitted attendance for ${classTag}`, "Attendance", `Attendance · Class ${classTag}`);
    openModal("dialog", { title: "Attendance Submitted Successfully!", text: "The demo attendance has been finalized successfully.", rows: [["Submission ID", r.id], ["Submitted", r.at], label, ["Subject", subjName], ["Attendance date", fmtLong(date)], stats], actions: [{ label: "Back to Attendance" }, { label: "View Submission Details", close: false, onClick: () => viewDetails(r) }, { label: "View Attendance", primary: true }] });
  };
  const askSave = () => openModal("dialog", { title: "Save Attendance?", text: "Your attendance changes will be saved as a draft. You can review and submit them later.", rows: rowsInfo.map((r) => r), actions: [{ label: "Cancel" }, { label: "Save Attendance", primary: true, close: false, onClick: doSave }] });
  const askSubmit = () => {
    if (unmarked > 0) return openModal("dialog", { title: "Mark all students first", text: `${unmarked} student${unmarked > 1 ? "s are" : " is"} not marked. Mark every student before final submission.`, actions: [{ label: "OK", primary: true }] });
    openModal("dialog", { title: "Confirm Attendance Submission", text: "Are you sure you want to submit the attendance for this class? Please review the attendance details before final submission.", rows: rowsInfo, actions: [{ label: "Go Back" }, { label: "Confirm & Submit", primary: true, close: false, onClick: doSubmit }] });
  };

  return (
    <>
      <FcHead title="Attendance Management" sub="Manage attendance for your assigned classes." />
      <div className="fc-stats4">
        {[["Total Students", String(total).padStart(2, "0"), Users], ["Present Students", String(present).padStart(2, "0"), CheckCircle2], ["Absent Students", String(absent).padStart(2, "0"), XCircle], ["Attendance Percentage", `${percent}%`, Percent]].map(([l, v, I]) => (
          <div className="fc-card stat" key={l}><div><small>{l}</small><b>{v}</b></div><I size={16} /></div>
        ))}
      </div>
      <div className="fc-filters bar picker">
        <Sel label="Semester" value={String(pk.sem)} onChange={pk.setSem} options={SEMS} />
        <Sel label="Section" value={pk.sec} onChange={pk.setSec} options={["A", "B", "C"]} />
        <Sel label="Subject" value={pk.subj} onChange={pk.setSubj} options={subjOptions} />
        <label className="fc-sel"><span>Attendance date</span><button className="fc-datebtn" onClick={() => openModal("calendar", { value: date, onPick: setDate })}>{fmtLong(date)} <Calendar size={12} /></button></label>
        <button className="tag" onClick={() => openModal("about", { what: "attendance" })}><Info size={11} /> Illustrative data</button>
      </div>

      {!alloc ? <section className="fc-card"><Empty title="No Classes Assigned" lines={["This section is not currently assigned to you.", "There is no attendance available for the selected semester and section."]} /></section>
        : pk.subj !== alloc.code ? <section className="fc-card"><Empty title="No Subject Assigned" lines={["No subject is assigned to this class.", "Select an allocated class to view its attendance."]} /></section>
        : !rec ? <section className="fc-card"><Empty title="No Attendance Recorded for This Date" lines={["No attendance records exist for the selected date."]} /><button className="btn btn-primary" onClick={start}>Start marking attendance</button></section>
        : (
          <div className="fc-grid-att">
            <section className="fc-card">
              <div className="fc-card-head"><div><h2>Student attendance</h2><p className="muted sm">{label}</p></div>
                <button className="btn" disabled={locked} onClick={markAll}><Check size={12} /> Mark All Present</button></div>
              <div className="lb-tablewrap"><table className="lb-table">
                <thead><tr>{["No.", "Student register number", "Student name", "Attendance status", "Mark attendance"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
                <tbody>{alloc.students.map((s, i) => (
                  <tr key={s[0]}><td>{String(i + 1).padStart(2, "0")}</td><td>{s[0]}</td><td>{s[1]}</td>
                    <td><span className={`fc-st ${marks[i] === "P" ? "p" : marks[i] === "A" ? "a" : ""}`}>{marks[i] === "P" ? "Present" : marks[i] === "A" ? "Absent" : "Not marked"}</span></td>
                    <td className="fc-toggle">
                      <button className={marks[i] === "P" ? "on p" : ""} disabled={locked} aria-pressed={marks[i] === "P"} onClick={() => set(i, "P")}>Present</button>
                      <button className={marks[i] === "A" ? "on a" : ""} disabled={locked} aria-pressed={marks[i] === "A"} onClick={() => set(i, "A")}>Absent</button>
                    </td></tr>))}</tbody></table></div>
              <div className="fc-foot"><span><b>{total - unmarked} of {total} students marked</b><small>{locked ? `Submitted · ${rec.submitted.id}` : rec.saved ? `Draft saved · ${rec.saved.at}` : "Review the register before final submission."}</small></span>
                <span className="fc-btns"><button className="btn" disabled={locked} onClick={askSave}>Save Attendance</button><button className="btn btn-primary" disabled={locked} onClick={askSubmit}>{locked ? "Submitted" : "Submit Attendance"}</button></span></div>
              <small className="faint">Illustrative roster · No live student records</small>
            </section>
            <aside className="fc-card">
              <h2>Attendance overview</h2><p className="muted sm">{label}</p>
              <div className="fc-center"><Ring pct={percent} size={96} color="var(--ok)" /><small>class attendance</small></div>
              <p className="fc-cap">Present versus absent</p>
              <div className="fc-split"><i style={{ width: `${pct(present, total)}%` }} /></div>
              <div className="fc-row2"><small>Present {percent}%</small><small>Absent {pct(absent, total)}%</small></div>
              <ul className="fc-legend-list"><li><span><i className="g" />Present</span><b>{String(present).padStart(2, "0")}</b></li><li><span><i className="r" />Absent</span><b>{String(absent).padStart(2, "0")}</b></li><li><span><i />Not marked</span><b>{String(unmarked).padStart(2, "0")}</b></li></ul>
              <div className="fc-soft"><b>{subjName}</b><small>{fmtLong(date)} · {total - unmarked === total ? `All ${total} students marked` : `${total - unmarked} of ${total} marked`}</small><small>{locked ? "Final · submitted" : "Review before final submission."}</small></div>
            </aside>
          </div>
        )}
    </>
  );
}

/* ---------------- IA Marks ---------------- */
export function IaMarks() {
  const { ia, setIa, openModal, log, toast } = useFac();
  const pk = usePicker();
  const [n, setN] = useState(1);
  const [edit, setEdit] = useState(false);
  const { alloc } = pk;
  const key = alloc ? `${alloc.sem}${alloc.sec}|IA${n}` : "";
  const rec = ia[key] || (alloc ? { marks: alloc.students.map(() => null), state: "draft" } : null);
  const marks = rec?.marks || [];
  const entered = marks.filter((m) => m !== null && m !== "");
  const nums = entered.map(Number);
  const avg = nums.length ? Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10) / 10 : 0;
  const locked = rec?.state === "submitted";
  const roster = alloc ? (alloc.sem === 3 && alloc.sec === "A" ? IA_3A_ROSTER : alloc.students.map((s) => [s[0], s[1]])) : [];
  const dist = [["0–19", 0, 19], ["20–29", 20, 29], ["30–39", 30, 39], ["40–50", 40, 50]].map(([l, a, b]) => [l, nums.filter((x) => x >= a && x <= b).length]);
  const maxCount = Math.max(1, ...dist.map((d) => d[1]));
  const invalid = marks.some((m) => m !== null && m !== "" && (Number.isNaN(Number(m)) || Number(m) < 0 || Number(m) > 50));
  const label = alloc ? `${ORD[alloc.sem - 1]} Semester · Section ${alloc.sec}` : "";
  useEffect(() => { setEdit(false); }, [pk.sem, pk.sec, n]);

  const setMark = (i, v) => setIa((s) => ({ ...s, [key]: { ...(s[key] || rec), marks: (s[key] || rec).marks.map((m, j) => (j === i ? v : m)) } }));
  const draft = () => { if (invalid) return toast("Marks must be between 0 and 50."); setIa((s) => ({ ...s, [key]: { ...(s[key] || rec) } })); setEdit(false); log(`Entered IA ${n} marks for ${alloc.sem}${alloc.sec}`, "IA Marks", `IA Marks · Class ${alloc.sem}${alloc.sec}`); toast("Draft saved."); };
  const submit = () => {
    if (invalid) return toast("Marks must be between 0 and 50.");
    if (entered.length < marks.length) return openModal("dialog", { title: "Enter all marks first", text: `${marks.length - entered.length} mark(s) are pending. Enter marks for every student before submitting.`, actions: [{ label: "OK", primary: true }] });
    openModal("dialog", {
      title: `Submit IA ${n} marks?`, text: "Review the selected class, assessment and entered marks.",
      rows: [label, `${alloc.code} · ${alloc.name} | IA ${n} | Maximum 50`, ["Entered", String(entered.length).padStart(2, "0")], ["Pending", "00"], ["Class average", `${avg} / 50`], "All marks are within 0–50. This preview uses illustrative data."],
      actions: [{ label: "Cancel" }, { label: "Confirm Submission", primary: true, close: false, onClick: () => {
        setIa((s) => ({ ...s, [key]: { ...(s[key] || rec), state: "submitted" } })); setEdit(false);
        log(`Submitted IA ${n} marks for ${alloc.sem}${alloc.sec}`, "IA Marks", `IA Marks · Class ${alloc.sem}${alloc.sec}`);
        openModal("dialog", { title: "IA Marks Submitted", text: `IA ${n} marks for ${label} were submitted successfully (demo).`, actions: [{ label: "Done", primary: true }] });
      } }],
    });
  };

  return (
    <>
      <FcHead title="Internal Assessment Marks" sub="Manage and review student internal assessment marks." />
      <div className="fc-stats4">
        {[["Total Students", String(marks.length).padStart(2, "0"), Users], ["Marks Entered", String(entered.length).padStart(2, "0"), CheckCircle2], ["Pending Marks", String(marks.length - entered.length).padStart(2, "0"), ClipboardList], ["Class Average", `${avg} / 50`, Percent]].map(([l, v, I]) => (
          <div className="fc-card stat" key={l}><div><small>{l}</small><b>{v}</b></div><I size={16} /></div>))}
      </div>
      <div className="fc-filters bar picker">
        <Sel label="Semester" value={String(pk.sem)} onChange={pk.setSem} options={SEMS} />
        <Sel label="Section" value={pk.sec} onChange={pk.setSec} options={["A", "B", "C"]} />
        <Sel label="Subject" value={pk.subj} onChange={pk.setSubj} options={subjOptions} />
        <span className="fc-sel"><span>Assessment</span><span className="fc-seg">{[1, 2, 3].map((x) => (<button key={x} className={n === x ? "on" : ""} onClick={() => setN(x)}>IA {x}</button>))}</span></span>
        <button className="tag" onClick={() => openModal("about", { what: "marks" })}><Info size={11} /> Illustrative marks</button>
      </div>
      {!alloc ? <section className="fc-card"><Empty title="No Classes Assigned" lines={["This section is not currently assigned to you.", "There are no internal assessment marks for the selected semester and section."]} /></section>
        : pk.subj !== alloc.code ? <section className="fc-card"><Empty title="No Subject Assigned" lines={["No subject is assigned to this class.", "Select an allocated class to view its marks."]} /></section>
        : (
          <div className="fc-grid-att">
            <section className="fc-card">
              <div className="fc-card-head"><div><h2>Student marks</h2><p className="muted sm">IA {n} · {label}</p></div>
                <button className="btn" disabled={locked} onClick={() => setEdit(!edit)}>{edit ? "Done Editing" : "Edit Marks"}</button></div>
              <div className="lb-tablewrap"><table className="lb-table">
                <thead><tr>{["No.", "Student register number", "Student name", `IA ${n} marks`, "Maximum marks", "Status"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
                <tbody>{roster.map((s, i) => {
                  const m = marks[i]; const has = m !== null && m !== "";
                  const bad = has && (Number.isNaN(Number(m)) || Number(m) < 0 || Number(m) > 50);
                  return (<tr key={s[0]}><td>{String(i + 1).padStart(2, "0")}</td><td>{s[0]}</td><td>{s[1]}</td>
                    <td>{edit && !locked ? <input className={`fc-mark ${bad ? "bad" : ""}`} type="number" min="0" max="50" aria-label={`IA ${n} marks for ${s[1]}`} value={m ?? ""} onChange={(e) => setMark(i, e.target.value === "" ? null : e.target.value)} /> : <span className="fc-markbox">{has ? m : "—"}</span>}</td>
                    <td>50</td><td><span className={`fc-st ${has ? "p" : ""}`}>{has ? "Entered" : "Pending"}</span></td></tr>);
                })}</tbody></table></div>
              <div className="fc-foot"><span><b>{entered.length} of {marks.length} marks entered{entered.length === marks.length ? " · Ready for submission" : ""}</b><small>Valid range: 0–50 marks. Review before final submission.</small></span>
                <span className="fc-btns"><button className="btn" disabled={locked} onClick={draft}>Save Draft</button><button className="btn btn-primary" disabled={locked} onClick={submit}>{locked ? "Submitted" : "Submit Marks"}</button></span></div>
              <small className="faint">Illustrative marks · Not live student records</small>
            </section>
            <aside className="fc-card">
              <h2>Performance summary</h2><p className="muted sm">IA {n} · {label}</p>
              <small>Class average</small><div className="fc-big sm">{avg} / 50<small>{Math.round((avg / 50) * 100)}% of maximum marks</small></div>
              <div className="fc-two"><div className="fc-soft"><small>Highest marks</small><b>{nums.length ? Math.max(...nums) : "—"} / 50</b></div><div className="fc-soft"><small>Lowest marks</small><b>{nums.length ? Math.min(...nums) : "—"} / 50</b></div></div>
              <p className="fc-cap">Student performance distribution</p>
              <ul className="fc-dist">{dist.map(([l, c]) => (<li key={l}><span>{l}</span><i><u style={{ width: `${(c / maxCount) * 100}%` }} /></i><b>{c}</b></li>))}</ul>
              <small className="faint">Based on {nums.length} entered marks · Maximum 50</small>
            </aside>
          </div>
        )}
    </>
  );
}

/* ---------------- Activity Log ---------------- */
export function ActivityLog() {
  const { activity, openModal } = useFac();
  const [cat, setCat] = useState("All Activities");
  const rows = activity.filter((r) => cat === "All Activities" || CAT_OF[r.cat] === cat);
  const pill = { Academic: "ac", Attendance: "at", "IA Marks": "ia", Schedule: "sc", Assignments: "as", "Profile & Account": "pr" };
  return (
    <>
      <FcHead title="Activity Log" sub="Review your recorded academic and curricular activities." />
      <section className="fc-card soft"><div className="fc-filters"><span className="fc-lbl"><b>Activity filter</b></span><Sel value={cat} onChange={setCat} options={CATEGORIES} /></div></section>
      <section className="fc-card">
        <div className="fc-card-head"><div><h2>Recent Activity · {rows.length} demo records</h2><p className="muted sm">Your activity history, shown in chronological order.</p></div>
          <button className="btn" disabled={rows.length === 0} onClick={() => openModal("export", { filter: cat, rows, openPreview: () => openModal("exportPreview", { filter: cat, rows }) })}><Download size={12} /> Export</button></div>
        <div className="lb-tablewrap"><table className="lb-table fc-act">
          <thead><tr><th>Date &amp; time</th><th>Activity description</th><th>Category</th><th></th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id} tabIndex={0} onClick={() => openModal("activity", { r })} onKeyDown={(e) => e.key === "Enter" && openModal("activity", { r })}>
              <td>{r.date} · {r.time}</td><td><b>{r.text}</b></td><td><span className={`fc-cat ${pill[r.cat]}`}>{r.cat}</span></td><td>Completed</td></tr>))}
            {rows.length === 0 && <tr><td colSpan={4} className="muted">No activity recorded for this category yet.</td></tr>}
          </tbody></table></div>
        <small className="faint">{rows.length ? "Select a record to view its details." : "Export becomes available once an activity has been recorded."}</small>
      </section>
    </>
  );
}
