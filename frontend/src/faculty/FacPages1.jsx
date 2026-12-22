import { Fragment, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ChevronLeft, ChevronRight, ExternalLink, MapPin, Presentation, ShieldCheck, Users } from "lucide-react";
import { useFac } from "./FacContext";
import { CLASSES, PERIODS, SCHED_PERIODS, SCHED_SUBJECTS, SEMESTERS_ROMAN, MY_SCHEDULE, WEEKS, WORKSPACES, cell, subjectsOf } from "./facData";
import { FcHead, Ring, Sel } from "./FacCommon";

/* ---------------- class timetable grid (dashboard + full timetable) ---------------- */
function Grid({ term, classes, subject, week, compact, mineOnly, onCell }) {
  const days = WEEKS[week].days;
  const rows = PERIODS.map((p, pi) => ({ p, pi }));
  const cellsAt = (pi, d) => classes.map((c) => cell(term, c, pi, d)).filter((x) => x && (!mineOnly || x.mine) && (subject === "All Subjects" || x.name === subject));
  const empty = classes.length === 0;
  return (
    <div className="lb-tablewrap">
      <table className={`fc-tt ${compact ? "compact" : ""}`}>
        <thead><tr><th>PERIOD / TIME</th>{days.map((d, i) => (<th key={d.iso} className={week === 1 && i === 0 ? "today" : ""}>{d.name}<small>{d.date}</small></th>))}</tr></thead>
        <tbody>
          {rows.map(({ p, pi }) => (
            <Fragment key={p.id}>
              {pi === 4 && <tr key="lunch" className="fc-lunch"><td colSpan={7}>LUNCH BREAK · 12:00–12:45</td></tr>}
              <tr key={p.id}>
                <td className="per"><b>{p.id}</b><small>{p.time}</small></td>
                {days.map((d, di) => {
                  const cs = empty ? [] : cellsAt(pi, di);
                  return (
                    <td key={d.iso}>
                      {cs.length === 0 ? <span className="dash">—</span> : cs.map((c) => (
                        <button key={c.cls} className={`fc-cell ${c.mine ? "mine" : ""}`} onClick={() => onCell({ ...c, day: `${d.name}, ${d.date} 2026`, period: p.id, time: p.time })}>
                          <b>{c.name}</b><small>{c.code}{c.lab ? " · Practical" : ""} · {c.cls} · {c.room} · {term === "odd" ? "Odd" : "Even"}</small>
                        </button>
                      ))}
                    </td>
                  );
                })}
              </tr>
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const WeekNav = ({ week, setWeek, openWeeks }) => (
  <span className="fc-weeknav">
    <button aria-label="Previous week" disabled={week === 0} onClick={() => setWeek(week - 1)}><ChevronLeft size={13} /></button>
    <button className="label" onClick={openWeeks}>{WEEKS[week].short}</button>
    <button aria-label="Next week" disabled={week === WEEKS.length - 1} onClick={() => setWeek(week + 1)}><ChevronRight size={13} /></button>
  </span>
);

/* ---------------- Dashboard ---------------- */
export function FacDashboard() {
  const { announcements, openModal, setAnnRead, profile, log } = useFac();
  const nav = useNavigate();
  const [slide, setSlide] = useState(0);
  const [week, setWeek] = useState(1);
  const [cls, setCls] = useState("All My Classes");
  const [term, setTerm] = useState("Odd semester");
  const t = term.startsWith("Odd") ? "odd" : "even";
  useEffect(() => { const i = setInterval(() => setSlide((s) => (s + 1) % announcements.length), 7000); return () => clearInterval(i); }, [announcements.length]);
  const a = announcements[slide];
  const classes = cls === "All My Classes" ? CLASSES : CLASSES.includes(cls) ? [cls] : [];
  const bars = [["3rd A", 91, "var(--accent)"], ["5th A", 76, "var(--chart-2)"], ["3rd B", 86, "var(--nav)"]];

  return (
    <>
      <FcHead title={`Welcome back, ${profile.name.includes("Dr.") ? "Professor" : profile.name}`} sub="Your department, classes and priorities today." />
      <section className="fc-carousel">
        <span className="fc-ico big"><Presentation size={15} /></span>
        <div className="fc-car-body">
          <b>{a.title}</b><small>{a.line}</small>
          <span className="fc-dots">{announcements.map((x, i) => (<i key={x.id} className={i === slide ? "on" : ""} />))}</span>
          <span className="fc-car-nav">
            <button aria-label="Previous announcement" onClick={() => setSlide((slide + announcements.length - 1) % announcements.length)}><ChevronLeft size={12} /></button>
            <button aria-label="Next announcement" onClick={() => setSlide((slide + 1) % announcements.length)}><ChevronRight size={12} /></button>
          </span>
        </div>
        <button className="btn btn-primary" onClick={() => { setAnnRead(true); openModal("announcement", { a }); }}>View</button>
      </section>

      <div className="fc-grid-dash">
        <section className="fc-card">
          <div className="fc-card-head">
            <h2>My Weekly Timetable</h2>
            <WeekNav week={week} setWeek={setWeek} openWeeks={() => openModal("weeks", { value: week, onPick: setWeek })} />
          </div>
          <div className="fc-filters">
            <Sel value={cls} onChange={setCls} options={["All My Classes", "3A", "3B", "3C", "5A"]} label="My classes" />
            <Sel value={term} onChange={setTerm} options={["Odd semester", "Even semester"]} />
            <span className="tag">Published</span>
            <button className="link" onClick={() => { log("Opened Full Timetable", "Academic", "Schedule · Full timetable"); nav("/faculty/timetable"); }}>View full timetable <ExternalLink size={11} /></button>
          </div>
          <Grid term={t} classes={classes} subject="All Subjects" week={week} compact mineOnly onCell={(c) => openModal("subject", { name: c.name, code: c.code, cls: c.cls, day: c.day, period: c.period, time: c.time, room: c.room })} />
          {classes.length === 0 && <p className="muted sm">No timetable is published for {cls} in this demo.</p>}
          <small className="faint">Showing your teaching allocations · LAB = practical session</small>
        </section>

        <section className="fc-card">
          <div className="fc-card-head"><div><h2>My Class Analytics</h2><p className="muted sm">3 assigned classes · 180 students</p></div><span className="fc-dept">This semester</span></div>
          <p className="muted sm">IA 1 marks performance</p>
          <div className="fc-big">81.0%<small>Class averages · out of 50 marks</small></div>
          <div className="fc-bars" role="img" aria-label="IA 1 class averages">
            {bars.map(([l, v, c]) => (<div key={l}><b>{v}%</b><i style={{ height: `${v}%`, background: c }} /><span>{l}</span></div>))}
          </div>
          <div className="fc-rings">
            <div><h3>Student attendance</h3><Ring pct={91} /><small>3A 91% · 5A 88% · 3B 94%</small><small className="faint">Average across assigned classes</small></div>
            <div><h3>Assignments submitted</h3><Ring pct={84} color="var(--nav)" /><small>151 / 180 submissions</small><small className="faint">3A 84% · 5A 90% · 3B 78%</small></div>
          </div>
          <div className="fc-progress">
            <div><b>Academic progress</b><strong>71.3%</strong></div>
            <ul>{[["3A", 72], ["5A", 68], ["3B", 74]].map(([l, v]) => (<li key={l}><span>{l}</span><i><u style={{ width: `${v}%` }} /></i><small>{v}%</small></li>))}</ul>
          </div>
        </section>
      </div>
    </>
  );
}

/* ---------------- Full timetable ---------------- */
export function FullTimetable() {
  const { openModal } = useFac();
  const nav = useNavigate();
  const [week, setWeek] = useState(1);
  const [sem, setSem] = useState("All Semesters");
  const [sec, setSec] = useState("All Classes");
  const [subject, setSubject] = useState("All Subjects");
  const [term, setTerm] = useState("Odd Semester");
  const t = term.startsWith("Odd") ? "odd" : "even";
  const classes = (sem === "All Semesters" || sem === "III Semester") ? (sec === "All Classes" ? CLASSES : [sec.replace("CSE ", "3")]) : [];
  const subs = ["All Subjects", ...subjectsOf(t)];
  useEffect(() => { setSubject("All Subjects"); }, [term]);
  return (
    <>
      <FcHead title="Full Timetable" noDate />
      <div className="fc-filters bar">
        <button className="link" onClick={() => nav("/faculty/schedule")}><ArrowLeft size={12} /> Back to Schedule</button>
        <WeekNav week={week} setWeek={setWeek} openWeeks={() => openModal("weeks", { value: week, onPick: setWeek })} />
        <button className="btn" onClick={() => setWeek(1)}>This week</button>
        <Sel label="Semester:" value={sem} onChange={setSem} options={["All Semesters", ...SEMESTERS_ROMAN]} />
        <Sel label="Section:" value={sec} onChange={setSec} options={["All Classes", "CSE A", "CSE B", "CSE C"]} />
        <Sel label="Subject:" value={subject} onChange={setSubject} options={subs} />
        <Sel label="Term:" value={term} onChange={setTerm} options={["Odd Semester", "Even Semester"]} />
      </div>
      <section className="fc-card">
        <Grid term={t} classes={classes} subject={subject} week={week} onCell={(c) => openModal("subject", { name: c.name, code: c.code, cls: c.cls, day: c.day, period: c.period, time: c.time, room: c.room })} />
        {classes.length === 0 && <p className="muted pad">No timetable is published for the selected semester in this demo.</p>}
        <small className="faint">Existing demonstration timetable · Scroll within the table to view all matching periods and classes.</small>
      </section>
    </>
  );
}

/* ---------------- My Schedule ---------------- */
const rng = (e) => { const a = SCHED_PERIODS[e.p].time.split("–")[0]; const b = SCHED_PERIODS[e.p + e.span - 1].time.split("–")[1]; return [a, b]; };

export function Schedule() {
  const { openModal, log } = useFac();
  const nav = useNavigate();
  const [week, setWeek] = useState(1);
  const [sem, setSem] = useState("III Semester");
  const [sec, setSec] = useState("All Classes");
  const [subject, setSubject] = useState("All Subjects");
  const [term, setTerm] = useState("Odd");
  const entries = (sem === "III Semester" ? MY_SCHEDULE[term.toLowerCase()] : [])
    .filter((e) => (sec === "All Classes" || e.cls === sec.replace("CSE ", "3")) && (subject === "All Subjects" || e.subj === subject));
  const days = WEEKS[week].days;
  const at = (d, p) => entries.find((e) => e.d === d && e.p === p);
  const covered = (d, p) => entries.find((e) => e.d === d && e.span === 2 && e.p === p - 1);
  const isCur = week === 1;
  const today = isCur ? entries.filter((e) => e.d === 0) : [];
  const upNext = today.filter((e) => rng(e)[0] > "10:30");
  const tomorrow = isCur ? entries.filter((e) => e.d === 1).sort((a, b) => a.p - b.p)[0] : null;
  const open = (e, d) => openModal("subject", { name: e.subj, code: e.code, cls: e.cls, day: `${days[d].name}, ${days[d].day} ${days[d].mon} 2026`, period: `P${e.p + 1}${e.span === 2 ? `–P${e.p + 2}` : ""}`, time: rng(e).join("–"), room: e.room });

  return (
    <>
      <FcHead title="My Schedule" sub="View and manage your assigned teaching timetable." />
      <div className="fc-filters bar">
        <WeekNav week={week} setWeek={setWeek} openWeeks={() => openModal("weeks", { value: week, onPick: setWeek })} />
        <button className="btn" onClick={() => setWeek(1)}>This week</button>
        <Sel label="Semester:" value={sem} onChange={setSem} options={SEMESTERS_ROMAN} />
        <Sel label="Section:" value={sec} onChange={setSec} options={["All Classes", "CSE A", "CSE B", "CSE C"]} />
        <Sel label="Subject:" value={subject} onChange={setSubject} options={SCHED_SUBJECTS} />
        <Sel label="Academic Term:" value={term} onChange={(v) => { setTerm(v); log(`Changed semester from ${term} to ${v}`, "Academic", "Schedule · Term selection"); }} options={["Odd", "Even"]} />
      </div>
      <div className="fc-grid-sched">
        <section className="fc-card">
          <div className="fc-card-head">
            <div><h2>Weekly timetable</h2><p className="muted sm">Your assigned teaching periods · Monday to Saturday</p></div>
            <span className="fc-legend"><button className="link" onClick={() => nav("/faculty/timetable")}>View full timetable <ExternalLink size={11} /></button><span className="tag"><i className="fc-dot inline" />Today's classes</span></span>
          </div>
          {entries.length === 0 ? (
            <div className="fc-empty"><b>No matching timetable allocations</b><p className="muted sm">Try another subject or class filter. No matching entry is available in this demo timetable.</p></div>
          ) : (
            <div className="lb-tablewrap">
              <table className="fc-tt sched">
                <thead><tr><th>PERIOD</th>{days.map((d, i) => (<th key={d.iso} className={isCur && i === 0 ? "today" : ""}>{d.short.toUpperCase()} {d.day}{isCur && i === 0 && <em>TODAY</em>}</th>))}</tr></thead>
                <tbody>
                  {SCHED_PERIODS.map((p, pi) => (
                    <tr key={p.id}>
                      <td className="per"><b>{p.id}</b><small>{p.time}</small></td>
                      {days.map((d, di) => {
                        if (covered(di, pi)) return null;
                        const e = at(di, pi);
                        return (
                          <td key={d.iso} rowSpan={e?.span || 1}>
                            {e ? (
                              <button className={`fc-cell ${isCur && di === 0 ? "mine" : ""}`} onClick={() => open(e, di)}>
                                <b>{e.short || e.subj}</b><small>{e.code} · {e.label}</small><small>{e.room}{e.span === 2 ? ` · ${rng(e).join("–")} · 2 periods` : ""}</small>
                              </button>
                            ) : <span className="dash">—</span>}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="fc-foot"><small>Morning break 10:40–10:55</small><small>Lunch 12:35–13:20</small><small>{entries.reduce((n, e) => n + e.span, 0)} teaching periods / week</small></div>
        </section>

        <aside className="fc-card soft">
          <h2>Upcoming classes</h2>
          {isCur && entries.length > 0 ? (
            <>
              <p className="muted sm">Monday, 23 November</p>
              {upNext.length === 0 && <p className="muted sm pad">No more classes today.</p>}
              {upNext.map((e, i) => (
                <div key={e.p} className="fc-up" onClick={() => open(e, 0)} role="button" tabIndex={0}>
                  {i === 0 && <span className="tag hot">UP NEXT</span>} <small className="faint">{rng(e).join(" – ")}</small>
                  <b>{e.subj}</b><small>{e.code} · III Semester / CSE {e.cls[1]}</small>
                  <small><MapPin size={11} /> {e.span === 2 ? `${e.room} · Two periods` : `Classroom ${e.room}`}</small>
                </div>
              ))}
              {tomorrow && (<><p className="fc-cap">TOMORROW</p><p className="fc-tom"><b>{rng(tomorrow)[0]} · {tomorrow.subj}</b><small>III Semester / CSE {tomorrow.cls[1]} · {tomorrow.room}</small></p></>)}
            </>
          ) : <p className="muted sm pad">{entries.length === 0 ? "No upcoming classes match your filters." : "Upcoming classes are shown for the current week."}</p>}
          <p className="fc-note"><ShieldCheck size={13} /> Only your assigned classes are shown.</p>
        </aside>
      </div>
    </>
  );
}

/* ---------------- Workspaces ---------------- */
const IconFor = ({ k }) => (k === "mentor" ? <Users size={16} /> : <Presentation size={16} />);

export function Workspace() {
  const nav = useNavigate();
  const [role, setRole] = useState("All assigned roles");
  const list = Object.values(WORKSPACES).filter((w) => role === "All assigned roles" || w.title === role);
  const order = ["class", "mentor", "teaching"];
  return (
    <>
      <FcHead title="My Workspaces" sub="Manage your additional academic responsibilities." />
      <section className="fc-roles">
        <div><h2>Your assigned roles</h2><p className="muted sm">3 assigned workspaces · Academic year 2026–27</p></div>
        <Sel value={role} onChange={setRole} options={["All assigned roles", "Class Teacher", "Mentor", "Teaching Faculty"]} />
      </section>
      <div className="fc-ws-grid">
        {order.map((k) => WORKSPACES[k]).filter((w) => list.includes(w)).map((w) => (
          <section className="fc-card ws" key={w.path}>
            <div className="ws-head"><span className="fc-ico big"><IconFor k={w.icon} /></span><div><h2>{w.title}</h2><small>{w.sub}</small></div><span className="tag"><i className="fc-dot inline" />Assigned</span></div>
            <p className="muted">{w.desc}</p>
            <div className="ws-stats">{w.stats.map(([n, l]) => (<div key={l}><b>{n}</b><small>{l}</small></div>))}</div>
            <ul className="ws-items">{w.items.map((i) => (<li key={i}>{i}</li>))}</ul>
            <button className="btn btn-primary lb-wide" onClick={() => nav(`/faculty/workspace/${w.path}`)}>Open Workspace <ChevronRight size={13} /></button>
          </section>
        ))}
      </div>
      <div className="fc-grid-dash two">
        <section className="fc-card">
          <h2>Recent workspace activity</h2>
          <ul className="fc-rows plain">
            <li><span className="muted sm">Class Teacher</span><b>Aditi Sharma · Address correction request</b><small>23 Nov 2026</small></li>
            <li><span className="muted sm">Mentor</span><b>Akash Kumar · Academic progress review saved</b><small>21 Nov 2026</small></li>
          </ul>
        </section>
        <p className="fc-note"><ShieldCheck size={13} /> Only roles assigned to you are shown.</p>
      </div>
    </>
  );
}

const Tiles = ({ items, onOpen }) => (
  <div className="fc-tiles">{items.map(([t, s]) => (<button key={t} className="fc-card tile" onClick={() => onOpen(t)}><b>{t}</b><small>{s}</small></button>))}</div>
);
const Stat = ({ items }) => (<div className="fc-stats">{items.map(([l, v]) => (<div className="fc-card" key={l}><small>{l}</small><b>{v}</b></div>))}</div>);

export function WorkspaceDetail() {
  const { kind } = useParams();
  const nav = useNavigate();
  const { openModal } = useFac();
  const open = (name) => { const t = Object.keys(TILE).includes(name) ? TILE[name] : name; if (t === "Class Timetable") return nav("/faculty/schedule"); openModal("tile", { name: t }); };
  const back = <button className="btn btn-primary" onClick={() => nav("/faculty/workspace")}><ArrowLeft size={13} /> Back to Workspace</button>;
  if (kind === "class")
    return (<>
      <FcHead title="Class Teacher Workspace" sub="III Semester · CSE A · Batch 2025–29 · 62 students · 3 pending requests" noDate />
      <h2 className="fc-h2">Assigned Class Overview</h2>
      <Stat items={[["Semester", "III Semester"], ["Section", "CSE A"], ["Batch", "2025–29"], ["Total Students", "62"], ["Pending Requests", "3"], ["Upcoming Activities", "2 this week"]]} />
      <Tiles onOpen={open} items={[["Student Information", "Student directory and academic details"], ["Class-related Requests", "Review student requests and approvals"], ["Class Activities", "Manage class and academic activities"], ["Student Attendance", "Attendance overview and follow-up"]]} />
      {back}</>);
  if (kind === "mentor")
    return (<>
      <FcHead title="Mentor Workspace" sub="12 assigned mentees · III & V Semesters · Student guidance and follow-up" noDate />
      <h2 className="fc-h2">Mentoring Overview</h2>
      <Stat items={[["Assigned Mentees", "12"], ["Students on Track", "9"], ["Need Follow-up", "3"], ["Assigned Semesters", "III & V"]]} />
      <Tiles onOpen={open} items={[["Assigned Mentee List", "View mentee profiles and assigned details"], ["Mentoring Activity Records", "View meetings, activity logs and mentor remarks"], ["Student Progress", "Review academic performance and attendance"], ["Follow-up Records", "Review pending follow-ups and next actions"]]} />
      {back}</>);
  return (<>
    <FcHead title="Teaching Faculty Workspace" sub="Assigned subjects, classes, timetable and student learning overview" noDate />
    <Stat items={[["Assigned Subjects", "3"], ["Assigned Classes", "5"], ["Total Students", "184"], ["Upcoming Classes", "4"]]} />
    <div className="fc-grid-dash two">
      <div><h2 className="fc-h2">Assigned Subjects</h2>
        <section className="fc-card"><table className="lb-table"><thead><tr>{["Subject Code", "Subject Name", "Semester", "Section", "Students"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{[["BCS304", "Data Structures", "III", "A", 62], ["BCS305", "Database Management Systems", "III", "A", 62], ["BCS306", "Computer Networks", "V", "B", 60]].map((r) => (<tr key={r[0]}>{r.map((c, i) => <td key={i}>{c}</td>)}</tr>))}</tbody></table></section></div>
      <div><h2 className="fc-h2">My Classes</h2>
        {[["III Semester · CSE A", "Data Structures · 62 students"], ["III Semester · CSE A", "Database Management · 62 students"], ["V Semester · CSE B", "Computer Networks · 60 students"]].map(([a, b]) => (<div className="fc-card mini" key={b}><b>{a}</b><small>{b}</small></div>))}</div>
    </div>
    <h2 className="fc-h2">Teaching Activities</h2>
    <Tiles onOpen={open} items={[["Class Timetable", "View upcoming classes and schedule"], ["Student Attendance", "Review assigned-class attendance"], ["Subject-wise Students", "Open subject student lists"], ["Academic Progress", "Review marks and learning progress"]]} />
    {back}</>);
}
const TILE = { "Student Information": "Student information", "Class-related Requests": "Class-related requests", "Class Activities": "Class activities", "Assigned Mentee List": "Assigned mentee list", "Mentoring Activity Records": "Mentoring activity records", "Student Progress": "Student progress" };
