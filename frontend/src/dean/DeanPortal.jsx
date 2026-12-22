import React, { useEffect, useState } from "react";
import { AlertTriangle, BarChart3, CalendarDays, CheckSquare, Clock, FileText, LayoutGrid, SlidersHorizontal, User, Users } from "lucide-react";
import "./dean.css";
import AppLayout from "../ui/AppLayout";
import { SampleBanner, Toast, useToast } from "../ui/components";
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

const SEM_RESULTS = [
  ["Sem III", 78], ["Sem IV", 82], ["Sem V", 84], ["Sem VI", 86], ["Sem VII", 88], ["Sem VIII", 86.4],
];

const DEPT_ATT = [
  ["CSE", 95.1], ["ECE", 74.2], ["ISE", 73.8], ["MECH", 71.3], ["CIVIL", 94.6],
];

const ATT_ROWS = [
  ["CSE", "III", "A", 94.7], ["CSE", "V", "B", 95.1], ["CSE", "VII", "A", 95.5],
  ["ECE", "III", "A", 73.8], ["ECE", "V", "B", 74.2], ["ECE", "VII", "A", 74.6],
  ["ISE", "III", "A", 73.4], ["ISE", "V", "B", 73.8], ["ISE", "VII", "A", 74.2],
  ["MECH", "III", "A", 70.9], ["MECH", "V", "B", 71.3], ["MECH", "VII", "A", 71.7],
  ["CIVIL", "III", "A", 94.2], ["CIVIL", "V", "B", 94.6], ["CIVIL", "VII", "A", 95.0],
];

const RESULT_ROWS = [
  ["CSE", "III", 250, 226, 90.4, 8.36], ["CSE", "V", 250, 228, 91.2, 8.42], ["CSE", "VII", 250, 230, 92.0, 8.48],
  ["ECE", "III", 200, 175, 87.5, 8.1], ["ECE", "V", 200, 177, 88.5, 8.16], ["ECE", "VII", 200, 179, 89.5, 8.22],
  ["ISE", "III", 245, 218, 89.0, 8.22], ["ISE", "V", 245, 220, 89.8, 8.28], ["ISE", "VII", 245, 222, 90.6, 8.34],
  ["MECH", "III", 170, 138, 81.2, 7.62], ["MECH", "V", 170, 140, 82.4, 7.68], ["MECH", "VII", 170, 142, 83.5, 7.74],
  ["CIVIL", "III", 120, 106, 88.3, 8.04], ["CIVIL", "V", 120, 107, 89.2, 8.1], ["CIVIL", "VII", 120, 109, 90.8, 8.16],
];

const INITIAL_REQUESTS = [
  { id: 1, title: "Attendance condonation", dept: "ECE", by: "Dr. Prakash S.", role: "HOD, ECE", priority: "High", desc: "Medical documentation submitted for attendance condonation.", status: "Escalated" },
  { id: 2, title: "Result revaluation", dept: "CSE", by: "Dr. Anitha Rao", role: "HOD, CSE", priority: "Medium", desc: "Semester V answer script requires revaluation.", status: "Awaiting review" },
  { id: 3, title: "Grade correction", dept: "ISE", by: "Dr. Meera Nair", role: "HOD, ISE", priority: "High", desc: "Correction requested after verification of IA and exam marks.", status: "Escalated" },
  { id: 4, title: "Exam rescheduling", dept: "MECH", by: "Dr. Kiran Kumar", role: "HOD, MECH", priority: "Medium", desc: "Exam date clashes with a practical examination; a new slot is requested.", status: "Awaiting review" },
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

function Bars() {
  return (
    <div className="bars">
      {SEM_RESULTS.map(([label, v], i) => (
        <div className="bar-col" key={label}>
          <span className="bar-val">{v}%</span>
          <div className="bar-track">
            <div className={`bar ${i === SEM_RESULTS.length - 1 ? "hot" : ""}`} style={{ height: `${v}%` }} />
          </div>
          <span className="bar-label">{label}</span>
        </div>
      ))}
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
   PAGES
   ===================================================================== */
function Dashboard({ go, pending, highCount, awaitingCount }) {
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setIdx((i) => (i + 1) % EVENTS.length), 5000);
    return () => clearInterval(t);
  }, []);
  const ev = EVENTS[idx];

  return (
    <>
      <div className="hero-row">
        <div className="hero">
          <h1>Welcome back, Dr. [Dean Name]</h1>
          <p>Your academic overview at a glance. Key decisions, department performance and upcoming engagements.</p>
        </div>
        <div className="date-card">
          <Icon name="calendar" size={18} />
          <div>
            <span className="accent-text">Sample data</span>
            <p>Monday, 02 November 2026 /<br />AY 2026-27 · Odd Semester</p>
          </div>
        </div>
      </div>

      <section className="event-banner" aria-live="polite">
        <div className="event-icon"><Icon name="calendar" size={22} /></div>
        <div className="event-body">
          <span className="accent-text">Upcoming Events</span>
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
          <h2>Weekly Academic Schedule</h2>
          <p className="muted">Dean-level meetings • 02–06 November 2026</p>
          <ScheduleGrid compact />
          <p className="muted foot">Attendance, results and escalated academic requests</p>
          <button className="btn soft" onClick={() => go("schedule")}>View full schedule →</button>
        </Card>

        <Card>
          <h2>Academic Overview</h2>
          <p className="muted">Attendance, results &amp; escalations • AY 2026-27</p>
          <div className="stats three">
            <Stat label="Overall Attendance" value="93.4%" note="Across 12 departments" />
            <Stat label="Overall Pass %" value="86.4%" note="↑ 3.2% vs last year" tone="good" />
            <Stat label="Escalated Requests" value={pending} note={`${highCount} high priority`} />
          </div>
          <h3 className="sub">Result performance by semester</h3>
          <Bars />
          <button className="callout" onClick={() => go("requests")}>
            <strong>{pending} escalated request{pending === 1 ? "" : "s"}</strong>
            <span>{highCount} high priority • {awaitingCount} awaiting review</span>
          </button>
        </Card>
      </div>
    </>
  );
}

function Attendance() {
  const [dept, setDept] = useState("All");
  const [sem, setSem] = useState("All");
  const rows = ATT_ROWS.filter((r) => (dept === "All" || r[0] === dept) && (sem === "All" || r[1] === sem));

  return (
    <>
      <PageHead title="Attendance" sub="Institution-wide attendance and students requiring attention" />
      <Card>
        <div className="stats three">
          <Stat label="Overall attendance" value="93.4%" note="Across 12 departments" />
          <Stat label="Departments below 75%" value="3" note="Requires HOD follow-up" />
          <Stat label="Students below 75%" value="128" note="Condonation review may apply" />
        </div>
      </Card>

      <div className="grid-att">
        <Card>
          <h2>Department-wise attendance</h2>
          <p className="muted">Five department samples • Overall attendance covers all 12 departments</p>
          <div className="hbars">
            {DEPT_ATT.map(([d, v]) => (
              <div key={d} className="hbar">
                <div className="hbar-top"><span>{d}</span><span className={v < 75 ? "bad" : "good"}>{v}%</span></div>
                <div className="hbar-track"><div className={`hbar-fill ${v < 75 ? "bad" : "good"}`} style={{ width: `${v}%` }} /></div>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <h2>Department attendance register</h2>
          <div className="filters">
            <Select label="Department" value={dept} options={["All", "CSE", "ECE", "ISE", "MECH", "CIVIL"]} onChange={setDept} />
            <Select label="Semester" value={sem} options={["All", "III", "V", "VII"]} onChange={setSem} />
          </div>
          <div className="table-scroll">
            <table className="tbl wide">
              <thead><tr><th>DEPARTMENT</th><th>SEMESTER</th><th>SECTION</th><th>ATTENDANCE %</th><th>STATUS</th></tr></thead>
              <tbody>
                {rows.map((r, i) => {
                  const bad = r[3] < 75;
                  return (
                    <tr key={i}>
                      <td>{r[0]}</td><td>{r[1]}</td><td>{r[2]}</td><td>{r[3].toFixed(1)}%</td>
                      <td><span className={`badge ${bad ? "bad" : "good"}`}>{bad ? "Critical" : "Good"}</span></td>
                    </tr>
                  );
                })}
                {rows.length === 0 && <tr><td colSpan="5" className="muted">No rows match these filters.</td></tr>}
              </tbody>
            </table>
          </div>
          <p className="muted foot">Table filters only • Scroll for more rows</p>
        </Card>
      </div>
    </>
  );
}

function Results() {
  const [dept, setDept] = useState("All");
  const [sem, setSem] = useState("All");
  const rows = RESULT_ROWS.filter((r) => (dept === "All" || r[0] === dept) && (sem === "All" || r[1] === sem));

  return (
    <>
      <PageHead title="Results" sub="Semester outcomes, pass percentages and student achievement" />
      <Card>
        <div className="stats four">
          <Stat label="Overall pass %" value="86.4%" note="↑ 3.2% vs last year" tone="good" />
          <Stat label="Distinction %" value="32.8%" note="Institution-wide results" />
          <Stat label="Backlog count" value="148" note="Student-subject backlogs" />
          <Stat label="Toppers" value="12" note="Department merit list" />
        </div>
      </Card>
      <div className="grid-att">
        <Card>
          <h2>Result performance by semester</h2>
          <Bars />
        </Card>
        <Card>
          <h2>Department-wise results</h2>
          <div className="filters">
            <Select label="Department" value={dept} options={["All", "CSE", "ECE", "ISE", "MECH", "CIVIL"]} onChange={setDept} />
            <Select label="Semester" value={sem} options={["All", "III", "V", "VII"]} onChange={setSem} />
          </div>
          <div className="table-scroll">
            <table className="tbl wide">
              <thead><tr><th>DEPARTMENT</th><th>SEMESTER</th><th>APPEARED</th><th>PASSED</th><th>PASS %</th><th>AVG SGPA</th></tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td>{r[0]}</td><td>{r[1]}</td><td>{r[2]}</td><td>{r[3]}</td><td>{r[4].toFixed(1)}%</td><td>{r[5].toFixed(2)}</td>
                  </tr>
                ))}
                {rows.length === 0 && <tr><td colSpan="6" className="muted">No rows match these filters.</td></tr>}
              </tbody>
            </table>
          </div>
          <p className="muted foot">Table filters only • Scroll for more rows</p>
        </Card>
      </div>
    </>
  );
}

function Requests({ requests, decide, pending, highCount, awaitingCount }) {
  const [tab, setTab] = useState("All");
  const tabs = ["All", "High priority", "Awaiting review", "Resolved"];
  const open = (r) => !["Approved", "Rejected", "Forwarded to Principal"].includes(r.status);

  const list = requests.filter((r) => {
    if (tab === "All") return true;
    if (tab === "High priority") return r.priority === "High" && open(r);
    if (tab === "Awaiting review") return r.status === "Awaiting review";
    return !open(r);
  });

  return (
    <>
      <PageHead title="Escalated Requests" sub="Academic requests escalated by HODs for Dean decisions" />
      <Card className="summary">
        <strong>{pending} escalated request{pending === 1 ? "" : "s"}</strong>
        <span className="muted">{highCount} high priority • {awaitingCount} awaiting review</span>
      </Card>

      <div className="tabs" role="tablist">
        {tabs.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{t}</button>
        ))}
      </div>

      <div className="req-list">
        {list.map((r) => (
          <Card key={r.id} className="req">
            <div className="req-top">
              <div>
                <h3>{r.title}</h3>
                <p className="muted">{r.dept} • Raised by {r.by} · {r.role}</p>
              </div>
              <span className={`badge ${r.priority === "High" ? "bad" : "neutral"}`}>{r.priority}</span>
            </div>
            <p className="muted">{r.desc}</p>
            <p className="req-status">{r.status}</p>
            {open(r) && (
              <div className="req-actions">
                <button className="btn primary" onClick={() => decide(r.id, "Approved")}>Approve</button>
                <button className="btn soft" onClick={() => decide(r.id, "Rejected")}>Reject</button>
                <button className="btn soft" onClick={() => decide(r.id, "Forwarded to Principal")}>Forward to Principal</button>
              </div>
            )}
          </Card>
        ))}
        {list.length === 0 && (
          <Card><p className="muted">Nothing here yet. Requests you decide on will appear under Resolved.</p></Card>
        )}
      </div>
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

function Profile({ go }) {
  const fields = [
    ["ROLE", "Dean · Academic Affairs"], ["INSTITUTION", "Sri Venkateshwara College of Engineering"],
    ["CAMPUS", "Bengaluru"], ["ACADEMIC YEAR", "AY 2026-27 · Odd Semester"],
  ];
  return (
    <>
      <PageHead title="Profile" sub="Your academic workspace identity" />
      <BackLink to="more" label="More" go={go} />
      <Card>
        <h2 className="big">Dr. [Dean Name]</h2>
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
  const [requests, setRequests] = useState(INITIAL_REQUESTS);
  const [toast, setToast] = useToast(2600);
  const [noteDot, setNoteDot] = useState(true);

  const go = (p) => { setPage(p); window.scrollTo({ top: 0 }); };

  const isOpen = (r) => !["Approved", "Rejected", "Forwarded to Principal"].includes(r.status);
  const openReqs = requests.filter(isOpen);
  const pending = openReqs.length;
  const highCount = openReqs.filter((r) => r.priority === "High").length;
  const awaitingCount = openReqs.filter((r) => r.status === "Awaiting review").length;

  const decide = (id, status) => {
    const r = requests.find((x) => x.id === id);
    setRequests((rs) => rs.map((x) => (x.id === id ? { ...x, status } : x)));
    setToast(`${r.title} (${r.dept}): ${status}`);
  };

  const activeNav = NAV_GROUP[page];

  let body;
  switch (page) {
    case "dashboard": body = <Dashboard go={go} pending={pending} highCount={highCount} awaitingCount={awaitingCount} />; break;
    case "attendance": body = <Attendance />; break;
    case "results": body = <Results />; break;
    case "requests": body = <Requests requests={requests} decide={decide} pending={pending} highCount={highCount} awaitingCount={awaitingCount} />; break;
    case "more": body = <More go={go} />; break;
    case "schedule": body = <Schedule go={go} />; break;
    case "calendar": body = <SimplePage title="Academic Calendar" go={go} head={["DATE", "ENGAGEMENT", "VENUE", "TIME"]} rows={CALENDAR} />; break;
    case "timetable": body = <Timetable go={go} />; break;
    case "workload": body = <SimplePage title="Faculty Workload" go={go} head={["DEPARTMENT", "FACULTY", "TEACHING HOURS / WEEK", "STATUS"]} rows={WORKLOAD} />; break;
    case "ia": body = <SimplePage title="IA Marks Summary" go={go} head={["DEPARTMENT", "SEMESTER", "AVERAGE / 50", "SUBMISSION"]} rows={IA} />; break;
    case "profile": body = <Profile go={go} />; break;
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
        name: "Dr. [Dean Name]",
        sub: "Dean · Academic Affairs",
        details: [["Institution", "Sri Venkateshwara College of Engineering"], ["Campus", "Bengaluru"], ["Academic year", "AY 2026-27 · Odd Semester"]],
        items: [
          { key: "profile", label: "Profile", icon: User, onSelect: () => go("profile") },
          { key: "settings", label: "Settings", icon: SlidersHorizontal, onSelect: () => go("settings") },
        ],
      }}
      onLogout={() => go("logout")}
      banner={<SampleBanner>The Dean portal is not connected to the backend yet. Nothing here is real data.</SampleBanner>}
    >
      <div className="dp">{body}</div>
      <Toast message={toast} />
    </AppLayout>
  );
}
