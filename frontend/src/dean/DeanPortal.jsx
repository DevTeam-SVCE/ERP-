import React, { useEffect, useState } from "react";
import { AlertTriangle, BarChart3, CalendarDays, CheckSquare, Clock, FileText, LayoutGrid, SlidersHorizontal, User, Users } from "lucide-react";
import "./dean.css";
import AppLayout from "../ui/AppLayout";
import { SampleBanner, SampleTag, Toast, useToast } from "../ui/components";
import { Live, NoRecords, fmtDate, num, pct, useApi } from "../api/live";
import { api } from "../api/client";
import { useApp } from "../store";

const todayLabel = () => new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
import { useTheme } from "../theme";

// lucide icons for the shared menu (the page bodies keep their own Icon set)
const LUCIDE = { grid: LayoutGrid, check: CheckSquare, bars: BarChart3, alert: AlertTriangle, calendar: CalendarDays, clock: Clock, users: Users, file: FileText, user: User, sliders: SlidersHorizontal };

/* =====================================================================
   DATA
   ===================================================================== */
const DAYS = ["MON 02", "TUE 03", "WED 04", "THU 05", "FRI 06"];

// [time, [mon, tue, wed, thu, fri]]  — string or [label, tinted]
const SCHEDULE = [
  ["09:30", ["Attendance Review", ["IA Marks Review", true], null, "HOD Academic Review", ["Timetable Review", true]]],
  ["11:00", [["Revaluation Review", true], null, "Exam Board", null, "Result Analysis"]],
  ["14:00", [null, "Condonation Review", ["Faculty Workload", true], "Semester Results", null]],
  ["15:30", ["Student Grievance", null, null, "Exam Rescheduling", null]],
];

const EVENTS = [
  { title: "Semester V Result Review", meta: "Today, 3:30 PM • Board Room", next: "Next: Attendance Review tomorrow at 10:00 AM" },
  { title: "Attendance Review", meta: "Tomorrow, 10:00 AM • Conference Hall", next: "Next: Escalated Requests Review on 04 Nov at 11:00 AM" },
  { title: "Escalated Requests Review", meta: "04 November, 11:00 AM • Academic Office", next: "Next: Exam Board on 05 Nov at 2:00 PM" },
];






const CALENDAR = [
  ["02 November", "Semester V Result Review", "Board Room", "3:30 PM"],
  ["03 November", "Attendance Review", "Conference Hall", "10:00 AM"],
  ["04 November", "Escalated Requests Review", "Academic Office", "11:00 AM"],
  ["05 November", "Exam Board", "Academic Office", "2:00 PM"],
  ["06 November", "Semester Results", "Conference Hall", "2:00 PM"],
];

const TIMETABLE = [
  ["CSE", "V", "Data Structures · 09:30", "Block A · 201"],
  ["ECE", "V", "Digital Systems · 11:00", "Block B · 104"],
  ["ISE", "III", "Programming Lab · 14:00", "Computing Lab 2"],
  ["MECH", "VII", "Design Practice · 09:30", "Design Studio"],
  ["CIVIL", "V", "Structures · 11:00", "Block C · 203"],
];

const WORKLOAD = [
  ["CSE", 42, 16, "Balanced"], ["ECE", 36, 17, "Balanced"], ["ISE", 28, 16, "Balanced"],
  ["MECH", 34, 18, "Review allocation"], ["CIVIL", 24, 16, "Balanced"],
];

const IA = [
  ["CSE", "V", 41.2, "Submitted"], ["ECE", "V", 39.4, "Submitted"], ["ISE", "V", 40.7, "Submitted"],
  ["MECH", "V", 36.8, "Submitted"], ["CIVIL", "V", 37.5, "Awaiting submission"],
];

const MORE_ITEMS = [
  ["calendar", "Academic Calendar", "Dates and upcoming academic engagements", "calendar"],
  ["timetable", "Timetable Overview", "Teaching sessions and weekly schedules", "clock"],
  ["workload", "Faculty Workload", "Teaching hours and faculty allocation", "users"],
  ["ia", "IA Marks Summary", "Internal assessment marks by department", "file"],
  ["profile", "Profile", "Your academic workspace identity", "user"],
  ["settings", "Settings", "Workspace preferences and notifications", "sliders"],
  ["logout", "Logout", "End the current portal session", "logout"],
];

const NOTIFICATIONS = [
  "2 high priority requests need your decision",
  "CIVIL IA marks are awaiting submission",
  "Semester V Result Review starts at 3:30 PM",
];

const NAV = [
  ["dashboard", "Dashboard", "grid"],
  ["attendance", "Attendance", "check"],
  ["results", "Results", "bars"],
  ["requests", "Escalated Requests", "alert"],
  ["more", "More", "dots"],
];

const SEARCH_INDEX = [
  ["Dashboard", "dashboard"], ["Attendance", "attendance"], ["Results", "results"],
  ["Escalated Requests", "requests"], ["More", "more"], ["Academic Calendar", "calendar"],
  ["Timetable Overview", "timetable"], ["Faculty Workload", "workload"], ["IA Marks Summary", "ia"],
  ["Profile", "profile"], ["Settings", "settings"], ["Full weekly schedule", "schedule"],
];

const NAV_GROUP = {
  dashboard: "dashboard", schedule: "dashboard", attendance: "attendance", results: "results", requests: "requests",
  more: "more", calendar: "more", timetable: "more", workload: "more", ia: "more", profile: "more", settings: "more", logout: "more",
};

/* =====================================================================
   ICONS
   ===================================================================== */
const ICONS = {
  grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  check: <><rect x="3" y="5" width="18" height="16" rx="2.5" /><path d="M8 3v4M16 3v4M3 10h18M9 15l2 2 4-4" /></>,
  bars: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  alert: <><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /><path d="M12 9v4M12 17h.01" /></>,
  dots: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2.5" /><path d="M8 3v4M16 3v4M3 10h18" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" /><circle cx="17" cy="9" r="2.5" /><path d="M17.5 14c2.5.3 4 2.1 4 5" /></>,
  file: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h6" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" /></>,
  sliders: <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4" />,
  logout: <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />,
  search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
  moon: <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z" />,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
  bell: <><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8" /><path d="M10.3 21a2 2 0 0 0 3.4 0" /></>,
  chevron: <path d="m9 6 6 6-6 6" />,
  down: <path d="m6 9 6 6 6-6" />,
};

function Icon({ name, size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

function Card({ children, className = "" }) {
  return <section className={`card ${className}`}>{children}</section>;
}

function PageHead({ title, sub }) {
  return (
    <header className="page-head">
      <h1>{title}</h1>
      {sub && <p>{sub}</p>}
    </header>
  );
}

function BackLink({ to, label, go, accent }) {
  return (
    <button className={`back ${accent ? "accent" : ""}`} onClick={() => go(to)}>
      ← {label}
    </button>
  );
}

function Select({ label, value, options, onChange }) {
  return (
    <label className="select">
      <span>{label}: </span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => <option key={o}>{o}</option>)}
      </select>
      <Icon name="down" size={14} />
    </label>
  );
}

function Table({ head, rows, wide }) {
  return (
    <div className="table-wrap">
      <table className={`tbl ${wide ? "wide" : ""}`}>
        <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}

function SimplePage({ title, go, head, rows }) {
  return (
    <>
      <PageHead title={title} sub="Academic Affairs • AY 2026-27 · Odd Semester" />
      <BackLink to="more" label="More" go={go} />
      <Card>
        <h2>{title}</h2>
        <p className="muted">Sample data • AY 2026-27 · Odd Semester</p>
        <Table head={head} rows={rows} />
      </Card>
    </>
  );
}

function ScheduleGrid({ compact }) {
  return (
    <div className="table-wrap">
      <div className={`sched ${compact ? "compact" : ""}`}>
        <div className="sched-head">
          <span>TIME</span>
          {DAYS.map((d) => <span key={d}>{d}</span>)}
        </div>
        {SCHEDULE.map(([time, cells]) => (
          <div className="sched-row" key={time}>
            <span className="sched-time">{time}</span>
            {cells.map((c, i) => {
              if (!c) return <span className="sched-cell empty" key={i}>—</span>;
              const [label, tint] = Array.isArray(c) ? c : [c, false];
              return (
                <span className="sched-cell" key={i}>
                  <span className={`pill ${tint ? "tint" : ""}`}>{label}</span>
                </span>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function Stat({ label, value, note, tone }) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <strong>{value}</strong>
      <span className={`stat-note ${tone || ""}`}>{note}</span>
    </div>
  );
}

/* =====================================================================
   LIVE DATA (GET /dean/*, /requests/*): Dashboard figures, Attendance,
   Results, Escalated Requests. Schedule, Calendar, Timetable, Workload
   and IA summary stay sample data (no endpoint).
   ===================================================================== */
const passBars = (depts) => depts.filter((d) => d.lastResultsPassPercent != null).map((d) => [d.code, Math.round(d.lastResultsPassPercent * 10) / 10]);

function Bars({ data }) {
  if (!data.length) return <p className="muted">No published results yet.</p>;
  return (
    <div className="bars">
      {data.map(([label, v], i) => (
        <div className="bar-col" key={label}>
          <span className="bar-val">{v}%</span>
          <div className="bar-track">
            <div className={`bar ${i === data.length - 1 ? "hot" : ""}`} style={{ height: `${v}%` }} />
          </div>
          <span className="bar-label">{label}</span>
        </div>
      ))}
    </div>
  );
}

function Dashboard({ go, dash, inbox, name }) {
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setIdx((i) => (i + 1) % EVENTS.length), 5000);
    return () => clearInterval(t);
  }, []);
  const ev = EVENTS[idx];
  const pending = (inbox.data || []).length;
  const overdue = (inbox.data || []).filter((r) => r.overdue).length;

  return (
    <>
      <div className="hero-row">
        <div className="hero">
          <h1>Welcome back, {name}</h1>
          <p>Your academic overview at a glance. Attendance, CIE, results and requests across the college.</p>
        </div>
        <div className="date-card">
          <Icon name="calendar" size={18} />
          <div>
            <span className="accent-text">{todayLabel()}</span>
            <p>{dash.data ? `AY ${dash.data.academicYear}` : ""}</p>
          </div>
        </div>
      </div>

      <section className="event-banner" aria-live="polite">
        <div className="event-icon"><Icon name="calendar" size={22} /></div>
        <div className="event-body">
          <span className="accent-text">Upcoming Events <SampleTag /></span>
          <h3>{ev.title}</h3>
          <p>{ev.meta} &nbsp;•&nbsp; {ev.next}</p>
        </div>
        <div className="dots">
          {EVENTS.map((_, i) => (
            <button key={i} className={i === idx ? "on" : ""} onClick={() => setIdx(i)} aria-label={`Show event ${i + 1}`} />
          ))}
        </div>
      </section>

      <div className="grid-2">
        <Card>
          <h2>Weekly Academic Schedule <SampleTag /></h2>
          <p className="muted">Dean-level meetings • not connected to the backend yet</p>
          <ScheduleGrid compact />
          <button className="btn soft" onClick={() => go("schedule")}>View full schedule →</button>
        </Card>

        <Card>
          <h2>Academic Overview</h2>
          <Live q={dash} what="Loading academic figures…">
            {(d) => (
              <>
                <p className="muted">Attendance, CIE &amp; results • AY {d.academicYear}</p>
                <div className="stats three">
                  <Stat label="Overall Attendance" value={pct(d.college?.attendancePercent)} note={`${num(d.college?.belowMinStudents)} below ${d.thresholds?.minAttendance}%`} />
                  <Stat label="CIE approved" value={pct(d.college?.ciePercentApproved)} note={`${num(d.college?.sectionsWaitingOnHod)} sections waiting on HOD`} />
                  <Stat label="Requests waiting" value={pending} note={`${overdue} overdue`} />
                </div>
                <h3 className="sub">{d.labels?.subjectPassRate || "Subject pass rate"} by department</h3>
                <Bars data={passBars(d.departments || [])} />
                <button className="callout" onClick={() => go("requests")}>
                  <strong>{pending} request{pending === 1 ? "" : "s"} waiting on you</strong>
                  <span>{overdue} overdue • {(d.workflowBottlenecks || []).length} workflow bottlenecks</span>
                </button>
              </>
            )}
          </Live>
        </Card>
      </div>

      <Card>
        <h2>Workflow bottlenecks</h2>
        <p className="muted">IA and attendance approvals still waiting, longest first</p>
        <Live q={dash} what="Loading workflows…">
          {(d) => (
            <Table head={["SECTION", "DEPARTMENT", "KIND", "STATUS", "WAITING ON", "DAYS"]}
              rows={(d.workflowBottlenecks || []).length
                ? d.workflowBottlenecks.map((w) => [w.label, w.department, w.kind, w.status.replace(/_/g, " "), w.waitingOn || "—", w.waitingDays ?? "—"])
                : [["Nothing is waiting.", "", "", "", "", ""]]} />
          )}
        </Live>
      </Card>
    </>
  );
}

function Attendance({ dash }) {
  const [deptId, setDeptId] = useState("");
  const depts = dash.data?.departments || [];
  const sel = deptId || (depts.find((d) => d.students > 0) || depts[0])?.departmentId;
  const dq = useApi(sel ? `/dean/departments/${sel}/academics` : null);
  const min = dash.data?.thresholds?.minAttendance ?? 85;

  return (
    <>
      <PageHead title="Attendance" sub="College-wide attendance and sections requiring attention" />
      <Live q={dash} what="Loading attendance…">
        {(d) => (
          <>
            <Card>
              <div className="stats three">
                <Stat label="Overall attendance" value={pct(d.college?.attendancePercent)} note={`AY ${d.academicYear}`} />
                <Stat label={`Departments below ${min}%`} value={depts.filter((x) => x.attendancePercent != null && x.attendancePercent < min).length} note="Requires HOD follow-up" />
                <Stat label={`Students below ${min}%`} value={num(d.college?.belowMinStudents)} note="Condonation review may apply" />
              </div>
            </Card>
            <div className="stack-cards">
              <Card>
                <h2>Department-wise attendance</h2>
                <p className="muted">Departments with classes this year</p>
                <div className="hbars">
                  {depts.filter((x) => x.attendancePercent != null).map((x) => {
                    const bad = x.attendancePercent < min;
                    return (
                      <div key={x.departmentId} className="hbar">
                        <div className="hbar-top"><span>{x.code}</span><span className={bad ? "bad" : "good"}>{pct(x.attendancePercent)}</span></div>
                        <div className="hbar-track"><div className={`hbar-fill ${bad ? "bad" : "good"}`} style={{ width: `${x.attendancePercent}%` }} /></div>
                      </div>
                    );
                  })}
                  {!depts.some((x) => x.attendancePercent != null) && <p className="muted">No attendance recorded yet.</p>}
                </div>
              </Card>
              <Card>
                <h2>Section attendance register</h2>
                <div className="filters">
                  <label className="select">
                    <span>Department: </span>
                    <select value={sel || ""} onChange={(e) => setDeptId(e.target.value)}>
                      {depts.map((x) => <option key={x.departmentId} value={x.departmentId}>{x.code}</option>)}
                    </select>
                    <Icon name="down" size={14} />
                  </label>
                </div>
                <Live q={dq} what="Loading sections…">
                  {(a) => (
                    <div className="table-scroll">
                      <table className="tbl wide">
                        <thead><tr><th>SECTION</th><th>SEMESTER</th><th>STUDENTS</th><th>ATTENDANCE %</th><th>ATTENDANCE WORKFLOW</th><th>STATUS</th></tr></thead>
                        <tbody>
                          {(a.sections || []).map((s) => {
                            const bad = s.attendancePercent != null && s.attendancePercent < min;
                            return (
                              <tr key={s.sectionId}>
                                <td>{s.label}</td><td>{s.semester}</td><td>{s.students}</td><td>{pct(s.attendancePercent)}</td>
                                <td>{String(s.attendanceStatus).replace(/_/g, " ")}</td>
                                <td>{s.attendancePercent == null ? <span className="badge neutral">No classes</span> : <span className={`badge ${bad ? "bad" : "good"}`}>{bad ? "Below minimum" : "Good"}</span>}</td>
                              </tr>
                            );
                          })}
                          {!(a.sections || []).length && <tr><td colSpan="6" className="muted">No sections this year.</td></tr>}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Live>
              </Card>
            </div>
          </>
        )}
      </Live>
    </>
  );
}

function Results({ dash }) {
  const [groupBy, setGroupBy] = useState("department");
  const [deptId, setDeptId] = useState("");
  const q = useApi("/dean/results", { groupBy, ...(deptId ? { departmentId: deptId } : {}) });
  const depts = dash.data?.departments || [];
  const GROUPS = { department: "Department", semester: "Semester", subject: "Subject" };

  return (
    <>
      <PageHead title="Results" sub="Published results: subject pass rate by department, semester or subject" />
      <Live q={q} what="Loading results…">
        {(r) => {
          const rows = r.rows || [];
          const appeared = rows.reduce((s, x) => s + (x.appeared || 0), 0);
          const passed = rows.reduce((s, x) => s + (x.passed || 0), 0);
          return (
            <>
              {!appeared && <NoRecords>No results are published yet. The pass rate appears once the exam results are published.</NoRecords>}
              <Card>
                <div className="stats three">
                  <Stat label={r.label || "Subject pass rate"} value={appeared ? pct((passed / appeared) * 100) : "—"} note="Pass / (pass + fail + absent)" />
                  <Stat label="Subject attempts" value={num(appeared)} note="Latest attempt per student and subject" />
                  <Stat label="Passed" value={num(passed)} note={`${num(appeared - passed)} not passed`} />
                </div>
              </Card>
              <div className="grid-att">
                <Card>
                  <h2>{r.label || "Subject pass rate"} by department</h2>
                  <Bars data={passBars(depts)} />
                </Card>
                <Card>
                  <h2>Results by {GROUPS[groupBy].toLowerCase()}</h2>
                  <div className="filters">
                    <Select label="Group by" value={GROUPS[groupBy]} options={Object.values(GROUPS)} onChange={(v) => setGroupBy(Object.keys(GROUPS).find((k) => GROUPS[k] === v))} />
                    <label className="select">
                      <span>Department: </span>
                      <select value={deptId} onChange={(e) => setDeptId(e.target.value)}>
                        <option value="">All</option>
                        {depts.map((x) => <option key={x.departmentId} value={x.departmentId}>{x.code}</option>)}
                      </select>
                      <Icon name="down" size={14} />
                    </label>
                  </div>
                  <div className="table-scroll">
                    <table className="tbl wide">
                      <thead><tr><th>{GROUPS[groupBy].toUpperCase()}</th><th>APPEARED</th><th>PASSED</th><th>PASS %</th></tr></thead>
                      <tbody>
                        {rows.map((x, i) => (
                          <tr key={i}><td>{x[groupBy]}</td><td>{x.appeared}</td><td>{x.passed}</td><td>{pct(x.passPercent)}</td></tr>
                        ))}
                        {!rows.length && <tr><td colSpan="4" className="muted">No published results yet.</td></tr>}
                      </tbody>
                    </table>
                  </div>
                </Card>
              </div>
            </>
          );
        }}
      </Live>
    </>
  );
}

function Requests({ inbox, decided, onDecided }) {
  const [tab, setTab] = useState("Pending");
  const [busy, setBusy] = useState(null);
  const [remarks, setRemarks] = useState({});
  const [error, setError] = useState({});
  const q = tab === "Pending" ? inbox : decided;

  const decide = async (r, decision) => {
    const text = (remarks[r.requestId] || "").trim();
    if (decision !== "approve" && !text) { setError({ ...error, [r.requestId]: "Add remarks to reject or forward." }); return; }
    setBusy(r.requestId); setError({ ...error, [r.requestId]: "" });
    try {
      await api.post(`/requests/${r.requestId}/decision`, { decision, remarks: text || undefined });
      onDecided(`${r.type}: ${decision === "approve" ? "approved" : decision === "reject" ? "rejected" : "forwarded"}`);
    } catch (e) {
      setError({ ...error, [r.requestId]: e.message || "Could not save the decision." });
    } finally { setBusy(null); }
  };

  return (
    <>
      <PageHead title="Escalated Requests" sub="Academic requests waiting on the dean" />
      <div className="tabs" role="tablist">
        {["Pending", "Decided"].map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{t}</button>
        ))}
      </div>
      <Live q={q} what="Loading requests…">
        {(rows) => (
          <div className="req-list">
            {rows.map((r) => (
              <Card key={r.requestId} className="req">
                <div className="req-top">
                  <div>
                    <h3>{r.type}{r.subject ? ` • ${r.subject}` : ""}</h3>
                    <p className="muted">{r.section || r.category} • Raised by {r.requester}</p>
                  </div>
                  <span className={`badge ${r.overdue ? "bad" : "neutral"}`}>{r.overdue ? "Overdue" : tab === "Pending" ? "Waiting" : r.status}</span>
                </div>
                {r.description && <p className="muted">{r.description}</p>}
                <p className="req-status">Raised {fmtDate(r.createdAt)}{r.dueAt ? ` • due ${fmtDate(r.dueAt)}` : ""}</p>
                {tab === "Pending" && (
                  <>
                    <textarea className="dp-remarks" rows={2} placeholder="Remarks (required to reject or forward)"
                      value={remarks[r.requestId] || ""} onChange={(e) => setRemarks({ ...remarks, [r.requestId]: e.target.value })} />
                    {error[r.requestId] && <p className="bad" role="alert">{error[r.requestId]}</p>}
                    <div className="req-actions">
                      <button className="btn primary" disabled={busy === r.requestId} onClick={() => decide(r, "approve")}>Approve</button>
                      <button className="btn soft" disabled={busy === r.requestId} onClick={() => decide(r, "reject")}>Reject</button>
                      <button className="btn soft" disabled={busy === r.requestId} onClick={() => decide(r, "forward")}>Forward</button>
                    </div>
                  </>
                )}
              </Card>
            ))}
            {!rows.length && <Card><p className="muted">{tab === "Pending" ? "Nothing is waiting on you." : "You have not decided any requests yet."}</p></Card>}
          </div>
        )}
      </Live>
    </>
  );
}

function More({ go }) {
  return (
    <>
      <PageHead title="More" sub="Academic services and workspace preferences" />
      <Card>
        <h2>Explore your academic workspace</h2>
        <p className="muted">Attendance, results and academic coordination</p>
        <ul className="more-list">
          {MORE_ITEMS.map(([id, title, sub, icon]) => (
            <li key={id}>
              <button onClick={() => go(id)}>
                <span className="more-icon"><Icon name={icon} /></span>
                <span className="more-text"><strong>{title}</strong><small>{sub}</small></span>
                <span className="more-chev"><Icon name="chevron" size={18} /></span>
              </button>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}

function Schedule({ go }) {
  return (
    <>
      <PageHead title="Full weekly schedule" sub="Academic Affairs • AY 2026-27 · Odd Semester" />
      <BackLink to="dashboard" label="Dashboard" go={go} accent />
      <Card>
        <h2>Weekly Academic Schedule</h2>
        <p className="muted">Dean-level meetings • 02–06 November 2026</p>
        <ScheduleGrid />
        <p className="muted foot">Attendance, results and escalated academic requests</p>
      </Card>
      <Card>
        <h2>Week at a glance</h2>
        <p className="muted">All timings are in IST. Attendance, results and escalated academic requests are coordinated by the Office of the Dean.</p>
      </Card>
    </>
  );
}

function Timetable({ go }) {
  return (
    <>
      <PageHead title="Timetable Overview" sub="Academic Affairs • AY 2026-27 · Odd Semester" />
      <BackLink to="more" label="More" go={go} />
      <Card>
        <h2>Timetable Overview</h2>
        <p className="muted">Sample data • AY 2026-27 · Odd Semester</p>
        <Table head={["DEPARTMENT", "SEMESTER", "SESSION", "VENUE"]} rows={TIMETABLE} />
      </Card>
      <button className="btn ghost" onClick={() => go("schedule")}>View full schedule →</button>
    </>
  );
}

function Profile({ go, name, user, year }) {
  const fields = [
    ["ROLE", "Dean · Academic Affairs"], ["USERNAME", user?.username || "–"],
    ["EMAIL", user?.email || "–"], ["ACADEMIC YEAR", year ? `AY ${year}` : "–"],
  ];
  return (
    <>
      <PageHead title="Profile" sub="Your academic workspace identity" />
      <BackLink to="more" label="More" go={go} />
      <Card>
        <h2 className="big">{name}</h2>
        {fields.map(([k, v]) => (
          <div className="field" key={k}><small>{k}</small><p>{v}</p></div>
        ))}
      </Card>
    </>
  );
}

function Settings({ go }) {
  const [theme, toggleTheme] = useTheme();
  const dark = theme === "dark";
  const rows = [
    ["Language", "English"], ["Time zone", "Asia / Kolkata (IST)"],
    ["Notifications", "In-app academic updates"], ["Workspace", "Sample data · Read-only preferences"],
  ];
  return (
    <>
      <PageHead title="Settings" sub="Workspace preferences and notification settings" />
      <BackLink to="more" label="More" go={go} />
      <Card>
        <h2>Workspace preferences</h2>
        <div className="pref-list">
          {rows.map(([k, v]) => (
            <div className="pref" key={k}><span>{k}</span><span className="muted">{v}</span></div>
          ))}
          <div className="pref">
            <span>Appearance</span>
            <button className="btn soft sm" onClick={toggleTheme}>{dark ? "Switch to light" : "Switch to dark"}</button>
          </div>
        </div>
      </Card>
    </>
  );
}

function Logout({ go, onLogout }) {
  return (
    <>
      <PageHead title="Logout" sub="End this sample portal session" />
      <BackLink to="more" label="More" go={go} />
      <Card>
        <h2 className="big">Leave your workspace?</h2>
        <p className="muted">You can return to the sample dashboard at any time. No live account is connected to this prototype.</p>
        <div className="req-actions">
          <button className="btn primary" onClick={onLogout}>Log out</button>
          <button className="btn soft" onClick={() => go("more")}>Cancel</button>
        </div>
      </Card>
    </>
  );
}

/* =====================================================================
   APP
   ===================================================================== */
export default function DeanPortal({ onSignOut }) {
  const [page, setPage] = useState("dashboard");
  const [toast, setToast] = useToast(2600);
  const [noteDot, setNoteDot] = useState(true);
  const { user } = useApp();
  const name = user?.name || user?.username || "Dean";
  const dash = useApi("/dean/dashboard");
  const inbox = useApi("/requests/inbox", { status: "pending" });
  const decided = useApi("/requests/inbox", { status: "decided" });

  const go = (p) => { setPage(p); window.scrollTo({ top: 0 }); };
  const onDecided = (msg) => { inbox.reload(); decided.reload(); dash.reload(); setToast(msg); };

  const activeNav = NAV_GROUP[page];

  let body;
  switch (page) {
    case "dashboard": body = <Dashboard go={go} dash={dash} inbox={inbox} name={name} />; break;
    case "attendance": body = <Attendance dash={dash} />; break;
    case "results": body = <Results dash={dash} />; break;
    case "requests": body = <Requests inbox={inbox} decided={decided} onDecided={onDecided} />; break;
    case "more": body = <More go={go} />; break;
    case "schedule": body = <Schedule go={go} />; break;
    case "calendar": body = <SimplePage title="Academic Calendar" go={go} head={["DATE", "ENGAGEMENT", "VENUE", "TIME"]} rows={CALENDAR} />; break;
    case "timetable": body = <Timetable go={go} />; break;
    case "workload": body = <SimplePage title="Faculty Workload" go={go} head={["DEPARTMENT", "FACULTY", "TEACHING HOURS / WEEK", "STATUS"]} rows={WORKLOAD} />; break;
    case "ia": body = <SimplePage title="IA Marks Summary" go={go} head={["DEPARTMENT", "SEMESTER", "AVERAGE / 50", "SUBMISSION"]} rows={IA} />; break;
    case "profile": body = <Profile go={go} name={name} user={user} year={dash.data?.academicYear} />; break;
    case "settings": body = <Settings go={go} />; break;
    case "logout": body = <Logout go={go} onLogout={onSignOut} />; break;
    default: body = null;
  }

  const SHORT = { requests: "Requests" };
  const navItem = ([id, label, icon]) => ({ key: id, label, short: SHORT[id], icon: LUCIDE[icon], active: activeNav === id, onSelect: () => go(id) });
  const find = (q) => SEARCH_INDEX
    .filter(([l]) => l.toLowerCase().includes(q.toLowerCase()))
    .map(([label, p]) => ({ key: p, label, hint: "Page", onSelect: () => go(p) }));

  return (
    <AppLayout
      portal="Dean Portal"
      onHome={() => go("dashboard")}
      nav={NAV.filter(([id]) => id !== "more").map(navItem)}
      more={MORE_ITEMS.filter(([id]) => id !== "logout").map(([id, label, , icon]) => navItem([id, label, icon]))}
      moreActive={activeNav === "more"}
      search={{ placeholder: "Search your workspace", find }}
      notifications={{
        sample: true,
        unread: noteDot ? NOTIFICATIONS.length : 0,
        onMarkAll: () => setNoteDot(false),
        items: NOTIFICATIONS.map((n) => ({ key: n, title: n, unread: noteDot })),
        footer: { label: "Open escalated requests", onSelect: () => go("requests") },
      }}
      profile={{
        name,
        sub: "Dean · Academic Affairs",
        details: [["Username", user?.username || "–"], ["Portal", "Dean"], ["Academic year", dash.data ? `AY ${dash.data.academicYear}` : "–"]],
        items: [
          { key: "profile", label: "Profile", icon: User, onSelect: () => go("profile") },
          { key: "settings", label: "Settings", icon: SlidersHorizontal, onSelect: () => go("settings") },
        ],
      }}
      onLogout={() => go("logout")}
      banner={<SampleBanner>Dashboard figures, Attendance, Results and Escalated Requests show live data. Schedule, Academic Calendar, Timetable, Faculty Workload and IA Marks Summary are still sample data.</SampleBanner>}
    >
      <div className="dp">{body}</div>
      <Toast message={toast} />
    </AppLayout>
  );
}
