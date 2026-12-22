import React, { useEffect, useMemo, useRef, useState } from "react";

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

function Crest() {
  return (
    <svg width="40" height="44" viewBox="0 0 40 44" aria-label="College crest" className="crest">
      <path d="M20 2 4 8v14c0 10 7 17 16 20 9-3 16-10 16-20V8z" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M20 10v22M12 17h16M13 25h14" stroke="currentColor" strokeWidth="1.4" fill="none" />
      <circle cx="20" cy="17" r="3" fill="currentColor" />
    </svg>
  );
}

/* =====================================================================
   SMALL SHARED COMPONENTS
   ===================================================================== */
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

function Settings({ go, dark, setDark }) {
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
            <button className="btn soft sm" onClick={() => setDark(!dark)}>{dark ? "Switch to light" : "Switch to dark"}</button>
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
  useEffect(() => () => { document.body.style.background = ""; }, []);
  const [page, setPage] = useState("dashboard");
  const [dark, setDark] = useState(false);
  const [requests, setRequests] = useState(INITIAL_REQUESTS);
  const [toast, setToast] = useState("");
  const [query, setQuery] = useState("");
  const [showNotes, setShowNotes] = useState(false);
  const [noteDot, setNoteDot] = useState(true);
  const notesRef = useRef(null);

  const go = (p) => { setPage(p); setQuery(""); setShowNotes(false); window.scrollTo({ top: 0 }); };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const close = (e) => { if (notesRef.current && !notesRef.current.contains(e.target)) setShowNotes(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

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

  const results = useMemo(
    () => (query.trim() ? SEARCH_INDEX.filter(([l]) => l.toLowerCase().includes(query.toLowerCase())) : []),
    [query]
  );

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
    case "settings": body = <Settings go={go} dark={dark} setDark={setDark} />; break;
    case "logout": body = <Logout go={go} onLogout={onSignOut} />; break;
    default: body = null;
  }


  return (
    <div className="app" data-theme={dark ? "dark" : "light"}>
      <style>{CSS}</style>

      <header className="topbar">
        <button className="brand" onClick={() => go("dashboard")} aria-label="Go to dashboard">
          <Crest />
          <span>
            <strong>Sri Venkateshwara College of Engineering</strong>
            <small>Academic Affairs • DEAN PORTAL</small>
          </span>
        </button>

        <div className="tools">
          <div className="search">
            <Icon name="search" size={18} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search your workspace" aria-label="Search your workspace" />
            {results.length > 0 && (
              <ul className="dropdown">
                {results.map(([l, p]) => <li key={p}><button onClick={() => go(p)}>{l}</button></li>)}
              </ul>
            )}
            {query.trim() && results.length === 0 && <ul className="dropdown"><li className="muted pad">No matching pages</li></ul>}
          </div>

          <button className="btn soft theme" onClick={() => setDark(!dark)}>
            <Icon name={dark ? "sun" : "moon"} size={16} /> {dark ? "Light" : "Dark"}
          </button>

          <div className="notes" ref={notesRef}>
            <button className="icon-btn" aria-label="Notifications" onClick={() => { setShowNotes(!showNotes); setNoteDot(false); }}>
              <Icon name="bell" size={22} />
              {noteDot && <i className="dot" />}
            </button>
            {showNotes && (
              <ul className="dropdown right">
                {NOTIFICATIONS.map((n) => <li key={n} className="pad">{n}</li>)}
              </ul>
            )}
          </div>

          <button className="avatar" onClick={() => go("profile")} aria-label="Open profile">DN</button>
        </div>
      </header>

      <main className="main">{body}</main>

      <nav className="bottom-nav" aria-label="Primary">
        {NAV.map(([id, label, icon]) => (
          <button key={id} className={activeNav === id ? "on" : ""} onClick={() => go(id)}>
            <span className="nav-ico"><Icon name={icon} size={22} /></span>
            <span className="nav-label">{label}</span>
          </button>
        ))}
      </nav>

      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

/* =====================================================================
   STYLES (kept in this file so the app is a single JSX file)
   ===================================================================== */
const CSS = `
*{box-sizing:border-box;margin:0}
html,body{background:#f4f0e9}
.app{
  --bg:#f4f0e9; --card:#fffdf9; --soft:#f4f0e9; --soft2:#f8f5ee; --border:#e8e0d3;
  --ink:#232f45; --muted:#7a8091; --accent:#dc5f4e; --accent-dark:#c0493a;
  --tint:#f6e7dd; --pill:#f1eee9; --banner:#fbebe4; --banner-border:#efc9bd;
  --good:#5d8a74; --good-bg:#e4f0ea; --bad:#c9483a; --bad-bg:#fbe9e3;
  --bar:#d9b8a5; --nav:#212b3d; --shadow:0 1px 2px rgba(35,47,69,.04);
  font-family:'Inter',system-ui,sans-serif; color:var(--ink); background:var(--bg);
  min-height:100vh; padding:16px 24px 120px; font-size:14px; line-height:1.45;
}
.app[data-theme=dark]{
  --bg:#141a26; --card:#1b2332; --soft:#232c3e; --soft2:#202939; --border:#2c3649;
  --ink:#eef0f5; --muted:#9aa3b5; --accent:#ef7a69; --accent-dark:#d9604f;
  --tint:#3a2f33; --pill:#252e40; --banner:#33262a; --banner-border:#5a3a39;
  --good:#7fc4a2; --good-bg:#1f3a30; --bad:#f08a7c; --bad-bg:#3d2528;
  --bar:#6b5a56; --nav:#0d121c;
}
.app{max-width:1240px;margin:0 auto}
html,body{background:#f4f0e9}
body:has(.app[data-theme=dark]){background:#141a26}
button{font:inherit;color:inherit;cursor:pointer;border:0;background:none}
button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
h1,h2,h3{font-weight:600}
.muted{color:var(--muted);font-size:13px}
.accent-text{color:var(--accent-dark);font-size:13px}
.foot{margin-top:14px}

/* top bar */
.topbar{display:flex;align-items:center;justify-content:space-between;gap:16px;background:var(--card);border:1px solid var(--border);border-radius:20px;padding:14px 20px;box-shadow:var(--shadow)}
.brand{display:flex;align-items:center;gap:12px;text-align:left}
.brand strong{display:block;font-size:16px;font-weight:600}
.brand small{color:var(--muted);font-size:12px}
.crest{color:var(--ink)}
.tools{display:flex;align-items:center;gap:12px}
.search{position:relative;display:flex;align-items:center;gap:10px;background:var(--soft);border-radius:12px;padding:0 14px;width:280px;height:40px;color:var(--muted)}
.search input{flex:1;border:0;background:none;font:inherit;color:var(--ink);min-width:0}
.search input::placeholder{color:var(--muted)}
.theme{display:inline-flex;align-items:center;gap:8px;height:40px;border:1px solid var(--border)}
.icon-btn{position:relative;width:40px;height:40px;display:grid;place-items:center;border-radius:12px}
.icon-btn:hover{background:var(--soft)}
.dot{position:absolute;top:8px;right:9px;width:7px;height:7px;border-radius:50%;background:var(--accent)}
.avatar{width:40px;height:40px;border-radius:50%;background:var(--accent);color:#fff;font-size:13px;font-weight:500}
.avatar:hover{background:var(--accent-dark)}
.notes{position:relative}
.dropdown{position:absolute;top:calc(100% + 8px);left:0;right:0;z-index:30;list-style:none;padding:6px;background:var(--card);border:1px solid var(--border);border-radius:14px;box-shadow:0 12px 30px rgba(20,26,38,.18);color:var(--ink)}
.dropdown.right{left:auto;width:290px}
.dropdown button{width:100%;text-align:left;padding:9px 10px;border-radius:9px}
.dropdown button:hover{background:var(--soft)}
.pad{padding:9px 10px;font-size:13px}

/* layout */
.main{margin-top:20px}
.card{background:var(--card);border:1px solid var(--border);border-radius:20px;padding:20px;margin-bottom:20px;box-shadow:var(--shadow)}
.card h2{font-size:16px;margin-bottom:6px}
.card h2.big{font-size:22px;margin-bottom:14px}
.card h3{font-size:15px}
.page-head{margin-bottom:14px}
.page-head h1{font-size:24px}
.page-head p{color:var(--muted);font-size:13px;margin-top:4px}
.grid-2{display:grid;grid-template-columns:1.25fr 1fr;gap:20px;align-items:start}
.grid-2 .card{margin-bottom:0}
.grid-att{display:grid;grid-template-columns:minmax(0,.85fr) minmax(0,1.4fr);gap:20px;align-items:start}
.grid-att .card{margin-bottom:0}

/* hero */
.hero-row{display:flex;justify-content:space-between;gap:20px;align-items:flex-start;margin-bottom:16px}
.hero{border-left:3px solid var(--accent);padding-left:16px;max-width:760px}
.hero h1{font-size:26px;margin-bottom:6px}
.hero p{color:var(--muted)}
.date-card{display:flex;gap:10px;background:var(--card);border:1px solid var(--border);border-radius:16px;padding:14px 18px;color:var(--accent-dark);flex-shrink:0}
.date-card p{color:var(--ink);font-size:13px;margin-top:2px}
.event-banner{position:relative;display:flex;align-items:center;gap:16px;background:var(--banner);border:1px solid var(--banner-border);border-radius:20px;padding:18px 22px;margin-bottom:20px}
.event-icon{width:44px;height:44px;border-radius:12px;background:var(--tint);display:grid;place-items:center;color:var(--accent-dark)}
.event-body h3{font-size:17px;margin:2px 0 4px}
.event-body p{color:var(--muted);font-size:13px}
.dots{margin-left:auto;display:flex;gap:10px;align-items:center}
.dots button{width:8px;height:8px;border-radius:50%;background:var(--bar);padding:0;transition:width .2s}
.dots button.on{width:18px;border-radius:6px;background:var(--accent)}

/* schedule */
.table-wrap{overflow-x:auto;margin-top:16px}
.sched{min-width:640px;display:grid;gap:6px}
.sched-head,.sched-row{display:grid;grid-template-columns:64px repeat(5,1fr);align-items:stretch}
.sched-head{background:var(--soft);border-radius:10px;padding:8px 0;color:var(--muted);font-size:12px;letter-spacing:.02em}
.sched-head span{padding:0 10px}
.sched-time{display:flex;align-items:center;padding:0 10px;font-size:13px}
.sched-cell{padding:5px 4px;display:flex;align-items:center;border-left:1px solid var(--border)}
.sched-cell.empty{color:var(--muted);padding-left:10px}
.pill{display:block;width:100%;background:var(--pill);border-radius:10px;padding:9px 11px;font-size:13px}
.pill.tint{background:var(--tint)}
.sched-row{border-top:1px solid var(--border);padding:2px 0}
.sched.compact .pill{font-size:12px;padding:8px 9px}

/* stats */
.stats{display:grid;gap:16px;margin-top:14px}
.stats.three{grid-template-columns:repeat(3,1fr)}
.stats.four{grid-template-columns:repeat(4,1fr)}
.card>.stats:first-child{margin-top:0}
.stat{background:var(--soft);border-radius:16px;padding:16px;display:flex;flex-direction:column;gap:6px;min-height:118px}
.stat-label{color:var(--muted);font-size:13px}
.stat strong{font-size:26px;font-weight:700}
.stat-note{color:var(--muted);font-size:12.5px}
.stat-note.good{color:var(--good)}
.sub{font-size:16px;margin:22px 0 4px}

/* bars */
.bars{display:flex;gap:14px;align-items:flex-end;height:280px;margin:18px 0 6px;padding-top:6px;border-top:1px solid var(--border)}
.bar-col{flex:1;display:flex;flex-direction:column;align-items:center;height:100%;gap:6px;justify-content:flex-end}
.bar-val{font-size:12px}
.bar-track{width:100%;flex:1;display:flex;align-items:flex-end;max-height:200px}
.bar{width:100%;background:var(--bar);border-radius:6px 6px 3px 3px;transition:height .5s ease}
.bar.hot{background:var(--accent)}
.bar-label{font-size:12px;color:var(--muted)}
.grid-2 .bars{height:230px}
.grid-2 .bar-track{max-height:150px}

.callout{display:flex;flex-direction:column;align-items:flex-start;gap:2px;width:100%;margin-top:16px;padding:14px 16px;border-radius:14px;background:var(--bad-bg);color:var(--bad);text-align:left}
.callout span{color:var(--muted);font-size:12.5px}
.callout:hover{filter:brightness(.97)}

/* buttons */
.btn{padding:11px 16px;border-radius:12px;font-size:13px;transition:filter .15s}
.btn.sm{padding:8px 12px}
.btn.soft{background:var(--soft)}
.btn.soft:hover{filter:brightness(.96)}
.btn.primary{background:var(--accent-dark);color:#fff}
.btn.primary:hover{filter:brightness(1.08)}
.btn.ghost{padding:10px 4px;margin-top:-4px}
.btn.ghost:hover{color:var(--accent-dark)}
.back{margin:0 0 14px;font-size:13px;padding:4px 6px;border-radius:8px;display:inline-block}
.back:hover{background:var(--soft)}
.back.accent{color:var(--accent-dark)}

/* attendance */
.hbars{display:flex;flex-direction:column;gap:22px;margin-top:22px}
.hbar-top{display:flex;justify-content:space-between;font-size:13px;margin-bottom:8px}
.hbar-track{height:8px;background:var(--soft);border-radius:6px;overflow:hidden}
.hbar-fill{height:100%;border-radius:6px;transition:width .5s}
.hbar-fill.good{background:var(--good)} .hbar-fill.bad{background:var(--accent)}
span.good,.good{color:var(--good)} span.bad,.bad{color:var(--bad)}
.filters{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin:16px 0}
.select{position:relative;display:flex;align-items:center;justify-content:center;gap:4px;background:var(--soft);border-radius:12px;height:42px;font-size:13px}
.select select{appearance:none;background:none;border:0;font:inherit;color:var(--ink);cursor:pointer;padding-right:4px}
.select select option{color:#232f45}
.select svg{pointer-events:none}
.table-scroll{max-height:380px;overflow:auto;border-radius:14px;background:var(--soft2)}
.tbl{width:100%;border-collapse:collapse;font-size:13px}
.tbl th{position:sticky;top:0;background:var(--soft);text-align:left;font-weight:400;color:var(--muted);font-size:12px;padding:14px 16px;letter-spacing:.02em;white-space:nowrap}
.tbl td{padding:15px 16px;white-space:nowrap}
.tbl tbody tr:nth-child(even){background:var(--soft2)}
.tbl tbody tr:nth-child(odd){background:var(--card)}
.table-wrap .tbl th:first-child{border-radius:12px 0 0 12px}
.table-wrap .tbl th:last-child{border-radius:0 12px 12px 0}
.table-wrap{margin-top:16px}
.badge{display:inline-block;padding:3px 10px;border-radius:6px;font-size:12px}
.badge.good{background:var(--good-bg);color:var(--good)}
.badge.bad{background:var(--bad-bg);color:var(--bad)}
.badge.neutral{background:var(--soft);color:var(--muted)}

/* requests */
.summary{display:flex;justify-content:space-between;align-items:center;padding:34px 20px}
.summary strong{font-size:16px}
.tabs{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-bottom:18px}
.tabs button{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:14px;position:relative}
.tabs button.on::after{content:"";position:absolute;left:50%;bottom:4px;width:24px;height:3px;border-radius:3px;background:var(--accent);transform:translateX(-50%)}
.tabs button:hover{background:var(--soft2)}
.req-list .card{margin-bottom:16px}
.req-top{display:flex;justify-content:space-between;gap:12px;margin-bottom:12px}
.req-top .muted{margin-top:2px}
.req-status{margin:14px 0 14px;font-size:13px}
.req-actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}

/* more */
.more-list{list-style:none;padding:0;margin-top:10px}
.more-list button{display:flex;align-items:center;gap:16px;width:100%;text-align:left;padding:18px 14px;border-radius:14px}
.more-list button:hover{background:var(--soft2)}
.more-icon{color:var(--accent)}
.more-text{flex:1;display:flex;flex-direction:column}
.more-text strong{font-weight:500;font-size:14px}
.more-text small{color:var(--muted);font-size:12.5px;margin-top:2px}
.more-chev{color:var(--muted)}

.field{margin-top:16px}
.field small{color:var(--muted);font-size:12px;letter-spacing:.02em}
.field p{margin-top:6px}
.pref-list{display:flex;flex-direction:column;gap:12px;margin-top:14px}
.pref{display:grid;grid-template-columns:200px 1fr;align-items:center;background:var(--soft);border-radius:10px;padding:13px 16px;font-size:13px}

/* bottom nav */
.bottom-nav{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);display:flex;gap:6px;background:var(--nav);border-radius:34px;padding:10px 22px;width:min(672px,calc(100% - 32px));justify-content:space-between;z-index:20;box-shadow:0 10px 30px rgba(20,26,38,.3)}
.bottom-nav button{flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;color:#c9cfdb;font-size:11.5px;padding:2px 4px}
.bottom-nav .nav-ico{width:36px;height:32px;display:grid;place-items:center;border-radius:10px}
.bottom-nav button.on{color:#ef7a69}
.bottom-nav button.on .nav-ico{background:#dc5f4e;color:#fff}
.bottom-nav button:hover:not(.on) .nav-ico{background:rgba(255,255,255,.08)}
.nav-label{text-align:center;line-height:1.15}

.toast{position:fixed;top:24px;left:50%;transform:translateX(-50%);background:var(--nav);color:#fff;padding:12px 20px;border-radius:12px;font-size:13px;z-index:50;box-shadow:0 10px 30px rgba(20,26,38,.3)}
.signed-out{min-height:80vh;display:grid;place-items:center}
.signed-out .card{max-width:440px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:12px;padding:36px}

/* responsive */
@media (max-width:1000px){
  .grid-2,.grid-att{grid-template-columns:1fr}
  .grid-2 .card,.grid-att .card{margin-bottom:0}
  .stats.four{grid-template-columns:repeat(2,1fr)}
  .hero-row{flex-direction:column}
}
@media (max-width:720px){
  .app{padding:12px 12px 120px}
  .topbar{flex-direction:column;align-items:stretch}
  .tools{flex-wrap:wrap}
  .search{flex:1;width:auto;min-width:160px}
  .stats.three,.stats.four{grid-template-columns:1fr}
  .tabs{grid-template-columns:repeat(2,1fr)}
  .event-banner{flex-direction:column;align-items:flex-start}
  .dots{margin-left:0}
  .bottom-nav{padding:8px 10px}
  .pref{grid-template-columns:1fr;gap:4px}
}
`;
