import React, { useEffect, useRef, useState } from "react";
import crest from "./assets/crest.png";
import mdPhoto from "./assets/md.jpg";

/* =====================================================================
   DATA
   ===================================================================== */
const MD_NAME = "Dr. Shashidhar Muniyappa";

const UPDATES = [
  {
    banner: "Board of Management review scheduled for 04 December",
    eyebrow: "04 DECEMBER 2026 / INSTITUTIONAL UPDATE",
    title: "Board of Management",
    sub: "Leadership review",
    body: "The Board of Management review is scheduled for 04 December. Use the leadership queue and reports to prepare the review pack.",
    a: ["Review decisions", "approvals"],
    b: ["Browse reports", "reports"],
  },
  {
    banner: "Fee collection summary is ready for leadership review",
    eyebrow: "24 NOVEMBER 2026 / INSTITUTIONAL UPDATE",
    title: "Fee collection review",
    sub: "Finance summary",
    body: "Finance has submitted the monthly collection summary. Collections stand at 86.1% of expected fees with ₹78.4 L outstanding.",
    a: ["Open fees", "fees"],
    b: ["Browse reports", "reports"],
  },
  {
    banner: "NAAC evidence mapping is due on 28 November",
    eyebrow: "28 NOVEMBER 2026 / INSTITUTIONAL UPDATE",
    title: "NAAC evidence mapping",
    sub: "Accreditation",
    body: "34 of 42 evidence items are ready. Review the submission timeline and confirm ownership for the remaining items.",
    a: ["Open compliance", "compliance"],
    b: ["Browse reports", "reports"],
  },
];

const WEEK = [
  { d: "TUE 24", ev: [["Board of Mgmt", "10:00", "Boardroom"], ["Principal meet", "15:00", "MD Office"]] },
  { d: "WED 25", ev: [["Admissions review", "11:30", "Meeting 2"], ["Dept. Heads", "12:00", "Conference"]] },
  { d: "THU 26", ev: [["Academic Council", "09:30", "Boardroom"], ["Exam committee", "14:30", "Meeting 1"]] },
  { d: "FRI 27", ev: [["Finance review", "14:00", "Finance"], ["Industry partner", "11:00", "Boardroom"]] },
  { d: "SAT 28", ev: [["Placement review", "11:00", "Seminar"], ["Student welfare", "13:00", "MD Office"]] },
  { d: "SUN 29", ev: [["Accreditation", "10:30", "Boardroom"], ["Strategy review", "15:30", "Boardroom"]] },
];

const FUNNEL = [["Applications", 1240], ["Offers issued", 980], ["Confirmed seats", 742], ["Enrolled students", 712]];
const PASS = [["CSE", 96.2], ["ECE", 93.4], ["ISE", 94.1], ["AI & DS", 91.8], ["Mechanical", 87.2], ["Civil", 84.6]];
const PLACE = [["CSE", 91], ["ECE", 83], ["ISE", 86], ["AI & DS", 84], ["Mechanical", 66], ["Civil", 58]];

const PROGRAMME_REPORTS = {
  Admissions: {
    title: "Admissions · Programme report", sub: "Applications, offers and enrolments by programme",
    head: ["Programme", "Applications", "Offers", "Enrolled", "Capacity"],
    rows: [["CSE", 320, 274, 218, 240], ["ECE", 210, 176, 132, 180], ["ISE", 190, 151, 118, 150], ["AI & DS", 180, 145, 112, 150], ["Mechanical", 170, 132, 91, 140], ["Civil", 170, 102, 79, 100]],
  },
  Fees: {
    title: "Fees · Programme report", sub: "Fee collection and balances by programme",
    head: ["Programme", "Expected", "Collected", "Pending", "Rate"],
    rows: [["CSE", "₹1.42 Cr", "₹1.29 Cr", "₹13 L", "91%"], ["ECE", "₹1.08 Cr", "₹95 L", "₹13 L", "88%"], ["ISE", "₹92 L", "₹79 L", "₹13 L", "86%"], ["AI & DS", "₹88 L", "₹73 L", "₹15 L", "83%"], ["Mechanical", "₹72 L", "₹56 L", "₹16 L", "78%"], ["Civil", "₹58 L", "₹43 L", "₹15 L", "74%"]],
  },
  Results: {
    title: "Results · Programme report", sub: "Pass rates and outcomes by programme",
    head: ["Programme", "Appeared", "Passed", "Backlogs", "Pass rate"],
    rows: [["CSE", "1,120", "1,077", 43, "96.2%"], ["ECE", 820, 766, 54, "93.4%"], ["ISE", 760, 715, 45, "94.1%"], ["AI & DS", 690, 633, 57, "91.8%"], ["Mechanical", 760, 663, 97, "87.2%"], ["Civil", 670, 567, 103, "84.6%"]],
  },
  Placements: {
    title: "Placements · Programme report", sub: "Placement outcomes by programme",
    head: ["Programme", "Eligible", "Placed", "Offers", "Rate"],
    rows: [["CSE", 360, 328, 412, "91%"], ["ECE", 250, 208, 244, "83%"], ["ISE", 220, 189, 226, "86%"], ["AI & DS", 210, 176, 218, "84%"], ["Mechanical", 240, 158, 177, "66%"], ["Civil", 200, 116, 109, "58%"]],
  },
};

const NOTIFS = [
  ["Admissions milestone reached", "Applications have crossed the institutional target for this phase.", "Today · 10:24 AM"],
  ["Fee collection review ready", "Finance has submitted the monthly collection summary.", "Today · 09:10 AM"],
  ["Placement review requested", "Placement cell requests a leadership review meeting.", "Yesterday · 04:45 PM"],
  ["Accreditation evidence update", "Compliance team marked 34 evidence items ready.", "Yesterday · 02:20 PM"],
  ["Academic results published", "Semester results are ready for institutional review.", "20 Nov · 11:15 AM"],
];

const MODULES = [
  ["Institutional Approvals", "approvals"], ["Department Oversight", "oversight"], ["Compliance & Accreditation", "compliance"],
  ["Institutional Reports", "reports"], ["Placements", "placements"], ["Reminders", "reminders"],
];

const INITIAL_REMINDERS = [
  { id: 1, t: "Academic Council agenda", d: "Review agenda papers and strategic recommendations", when: "27 Nov 2026 · 10:00", p: "High", s: "active" },
  { id: 2, t: "Board of Management briefing", d: "Approve the quarterly institutional review pack", when: "29 Nov 2026 · 11:30", p: "High", s: "active" },
  { id: 3, t: "NAAC evidence review", d: "Confirm evidence ownership and submission readiness", when: "02 Dec 2026 · 14:00", p: "Medium", s: "active" },
  { id: 4, t: "Finance committee follow-up", d: "Review scholarship approvals and ageing dues", when: "04 Dec 2026 · 12:00", p: "Medium", s: "active" },
  { id: 5, t: "Scholarship committee sign-off", d: "Confirm the revised scholarship list with Finance", when: "22 Nov 2026 · 15:00", p: "High", s: "overdue" },
  ...[
    ["Admissions round 2 review", "17 Nov 2026 · 11:00"], ["Placement cell briefing", "15 Nov 2026 · 14:30"],
    ["Exam committee report", "14 Nov 2026 · 10:00"], ["Infrastructure walkthrough", "12 Nov 2026 · 09:30"],
    ["Faculty recruitment update", "10 Nov 2026 · 12:00"], ["Safety audit follow-up", "08 Nov 2026 · 16:00"],
    ["Industry MoU discussion", "06 Nov 2026 · 11:30"], ["Quarterly budget review", "03 Nov 2026 · 15:00"],
  ].map(([t, when], i) => ({ id: 10 + i, t, d: "Completed and filed with Institutional Administration", when, p: "Medium", s: "completed" })),
];

const INITIAL_QUEUE = [
  { id: 1, name: "Budget reallocation", office: "Finance", priority: "High", status: "Awaiting MD" },
  { id: 2, name: "Scholarship exception", office: "Admissions", priority: "High", status: "Awaiting MD" },
  { id: 3, name: "New industry MoU", office: "Placements", priority: "Medium", status: "Review" },
  { id: 4, name: "Infrastructure request", office: "Administration", priority: "Medium", status: "Review" },
  { id: 5, name: "Faculty recruitment plan", office: "HR", priority: "Medium", status: "Pending" },
];

const PROGRAMMES = [
  ["Computer Science & Engineering", 96.2, 91, true], ["Electronics & Communication", 93.4, 88, true],
  ["Information Science", 94.1, 86, true], ["Mechanical Engineering", 87.2, 78, false], ["Civil Engineering", 84.6, 74, false],
];

const TIMELINE = [
  ["28 NOV", "NAAC evidence mapping", "Accreditation", "In review"], ["02 DEC", "AICTE annual report", "Regulatory", "In progress"],
  ["05 DEC", "Academic audit", "Internal", "Ready"], ["08 DEC", "Safety compliance", "Facilities", "In progress"],
  ["12 DEC", "Statutory disclosures", "Governance", "Ready"],
];

const CATALOGUE = [
  ["XLSX", "Fee collection summary", "6 sheets · Updated 22 Nov"], ["PDF", "Academic performance", "8 pages · Updated 20 Nov"],
  ["PDF", "Placement outcomes", "5 pages · Updated 18 Nov"], ["XLSX", "Compliance tracker", "3 sheets · Updated 16 Nov"],
];

const NAV = [["dashboard", "Dashboard", "home"], ["fees", "Fees", "brief"], ["admissions", "Admissions", "users"], ["results", "Results", "chart"], ["more", "More", "dots"]];
const NAV_ACTIVE = { dashboard: "dashboard", fees: "fees", admissions: "admissions", results: "results" };

/* =====================================================================
   ICONS & SMALL PIECES
   ===================================================================== */
const P = {
  home: <><path d="M3 11 12 3l9 8" /><path d="M5 10v10h14V10" /><path d="M10 20v-6h4v6" /></>,
  brief: <><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 13h18" /></>,
  users: <><circle cx="9" cy="8" r="3.2" /><path d="M3 20c0-3.4 2.7-5.5 6-5.5s6 2.1 6 5.5" /><circle cx="17" cy="9" r="2.4" /><path d="M17.5 14.2c2.2.3 3.5 2 3.5 4.8" /></>,
  chart: <path d="M3 3v18h18M7 15l4-4 3 3 6-7" />,
  dots: <><circle cx="5" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="19" cy="12" r="1.2" /></>,
  bell: <><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8" /><path d="M10.3 21a2 2 0 0 0 3.4 0" /></>,
  phone: <><rect x="6" y="2" width="12" height="20" rx="2.5" /><path d="M11 18h2" /></>,
  cal: <><rect x="3" y="5" width="18" height="16" rx="2.5" /><path d="M8 3v4M16 3v4M3 10h18" /></>,
  file: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5M9 13h6M9 17h6" /></>,
  chevR: <path d="m9 6 6 6-6 6" />,
  chevD: <path d="m6 9 6 6 6-6" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>,
  moon: <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z" />,
  check: <><rect x="4" y="4" width="16" height="16" rx="3" /><path d="m8.5 12 2.5 2.5 4.5-5" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  cap: <><path d="m2 9 10-5 10 5-10 5z" /><path d="M6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5" /></>,
  card: <><rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="M3 10h18" /></>,
};
function Ico({ n, s = 20, w = 1.7 }) {
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[n]}</svg>
  );
}

const Btn = ({ kind = "sand", className = "", children, ...p }) => (
  <button className={`btn ${kind} ${className}`} {...p}>{children}</button>
);

function Title({ eyebrow, title, sub, right }) {
  return (
    <div className="title-row">
      <div className={eyebrow ? "title plain" : "title"}>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        <p>{sub}</p>
      </div>
      {right}
    </div>
  );
}

function Stat4({ items, active, setActive }) {
  return (
    <div className="stats4">
      {items.map(([l, v], i) => (
        <button key={l} className={`mstat ${active === i ? "on" : ""}`} onClick={() => setActive(i)}>
          <span>{l}</span><strong>{v}</strong>
        </button>
      ))}
    </div>
  );
}

function WatchCard({ eyebrow, big, line, head, text, rows }) {
  return (
    <section className="card watch">
      <div className="eyebrow">{eyebrow}</div>
      <div className="big">{big}</div>
      <p className="watch-line">{line}</p>
      <hr />
      <h3>{head}</h3>
      <p className="watch-text">{text}</p>
      <div className="watch-rows">
        {rows.map(([k, v]) => <div key={k}><span>{k}</span><strong>{v}</strong></div>)}
      </div>
    </section>
  );
}

function Donut({ pct, size = 226, stroke = 28, children }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  return (
    <div className="donut" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--sand)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--coral)" strokeWidth={stroke}
          strokeDasharray={`${(c * pct) / 100} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      <div className="donut-in">{children}</div>
    </div>
  );
}

function DotPlot({ compact }) {
  const x = (v) => `${((v - 80) / 20) * 100}%`;
  const rowH = compact ? 36 : 37.5;
  return (
    <div className={`dotplot ${compact ? "compact" : ""}`} style={{ height: rowH * 6 + 34 }}>
      <div className="dp-plot" style={{ height: rowH * 6 }}>
        {[80, 85, 90, 95, 100].map((t) => <i key={t} className="vl" style={{ left: x(t) }} />)}
        {PASS.map((_, i) => <i key={i} className="hl" style={{ top: rowH * i + rowH / 2 }} />)}
        <i className="inst" style={{ left: x(92.6) }} />
        {PASS.map(([n, v], i) => (
          <b key={n} className={`dot ${v < 90 ? "hot" : ""}`} style={{ left: x(v), top: rowH * i + rowH / 2 }} />
        ))}
        <div className="dp-axis">{[80, 85, 90, 95, 100].map((t) => <span key={t} style={{ left: x(t) }}>{t}%</span>)}</div>
      </div>
      {PASS.map(([n, v], i) => (
        <React.Fragment key={n}>
          <span className="dp-label" style={{ top: rowH * i + rowH / 2 }}>{n}</span>
          <span className="dp-val" style={{ top: rowH * i + rowH / 2 }}>{v}%</span>
        </React.Fragment>
      ))}
    </div>
  );
}

/* =====================================================================
   MODALS
   ===================================================================== */
function Modal({ children, onClose, wide, className = "" }) {
  useEffect(() => {
    const k = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? "wide" : ""} ${className}`} role="dialog" aria-modal="true">{children}</div>
    </div>
  );
}

function RecordShell({ children, line }) {
  return (
    <>
      <h2>Institutional record</h2>
      <p className="m-sub">Select a record from your workspace to review its details.</p>
      {line && <p className="m-line">{line}</p>}
      <div className="m-btns">{children}</div>
      <div className="m-foot">MD PORTAL</div>
    </>
  );
}

function ClarifyModal({ name, close, done }) {
  const [msg, setMsg] = useState("");
  return (
    <Modal onClose={close}>
      <RecordShell line={msg || undefined}>
        <Btn onClick={() => setMsg("Please share supporting documents.")}>Request supporting documents</Btn>
        <Btn onClick={() => setMsg("Please share an updated timeline.")}>Request a timeline update</Btn>
        <Btn kind="coral" onClick={() => done(msg ? `Clarification requested${name ? ` · ${name}` : ""}` : "Prototype request confirmed")}>Confirm prototype request</Btn>
        <Btn onClick={close}>Cancel</Btn>
      </RecordShell>
    </Modal>
  );
}

function AddReminderModal({ close, add }) {
  const opts = ["Board of Management briefing", "NAAC evidence review", "Finance committee follow-up"];
  const [sel, setSel] = useState(opts[0]);
  return (
    <Modal onClose={close}>
      <RecordShell line={sel}>
        {opts.map((o) => <Btn key={o} className={sel === o ? "picked" : ""} onClick={() => setSel(o)}>{o}</Btn>)}
        <Btn kind="coral" onClick={() => add(sel)}>Add selected reminder</Btn>
        <Btn onClick={close}>Cancel</Btn>
      </RecordShell>
    </Modal>
  );
}

function ProgrammeModal({ which, close }) {
  const r = PROGRAMME_REPORTS[which];
  return (
    <Modal onClose={close} wide>
      <h2>{r.title}</h2>
      <p className="m-sub small">{r.sub}</p>
      <table className="rtbl">
        <thead><tr>{r.head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{r.rows.map((row, i) => <tr key={i}>{row.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
      </table>
      <div className="m-right"><Btn onClick={close}>Close report</Btn></div>
    </Modal>
  );
}

function EditProfile({ theme, close, save }) {
  const [t, setT] = useState(theme);
  return (
    <Modal onClose={close} className="edit">
      <div className="edit-head">
        <div><h2>Edit profile</h2><p className="m-sub small">Review your official account details and personalize this workspace.</p></div>
        <button className="sq" onClick={close} aria-label="Close"><Ico n="close" /></button>
      </div>
      <div className="id-card"><img src={mdPhoto} alt="" /><div><strong>{MD_NAME}</strong><span>Managing Director · SVCE-MD-001</span></div></div>
      <div className="row-between"><h3>Official details</h3><small className="muted">Read-only</small></div>
      <div className="form-grid">
        <label>NAME<input readOnly value={MD_NAME} /></label>
        <label>OFFICIAL EMAIL<input readOnly value="md.office@svce.ac.in" /></label>
        <label className="span2">OFFICE<input readOnly value="SVCE Main Office · Bengaluru" /></label>
      </div>
      <hr />
      <div className="row-between">
        <div><h3>Appearance</h3><p className="m-sub small">Apply a light or dark palette across this session.</p></div>
        <Seg value={t} onChange={setT} />
      </div>
      <hr />
      <p className="m-sub small">Official changes are reviewed by Institutional Administration.</p>
      <div className="m-right gap"><Btn onClick={close}>Cancel</Btn><Btn kind="coral" onClick={() => save(t)}>Save changes</Btn></div>
    </Modal>
  );
}

function Seg({ value, onChange }) {
  return (
    <div className="seg" role="group" aria-label="Appearance">
      {["light", "dark"].map((k) => (
        <button key={k} className={value === k ? "on" : ""} onClick={() => onChange(k)}>{k === "light" ? "Light" : "Dark"}</button>
      ))}
    </div>
  );
}

/* =====================================================================
   PAGES
   ===================================================================== */
function Dashboard({ x }) {
  const [slide, setSlide] = useState(0);
  const [day, setDay] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setSlide((s) => (s + 1) % UPDATES.length), 6000);
    return () => clearInterval(t);
  }, []);
  const u = UPDATES[slide];
  return (
    <>
      <Title title={`Welcome back, ${MD_NAME}`} sub="Your institution overview, performance and priorities." />
      <section className="banner">
        <div className="eyebrow c">INSTITUTIONAL UPDATE</div>
        <strong>{u.banner}</strong>
        <div className="dots">{UPDATES.map((_, i) => <button key={i} className={i === slide ? "on" : ""} onClick={() => setSlide(i)} aria-label={`Update ${i + 1}`} />)}</div>
        <button className="btn white view" onClick={() => x.setModal({ k: "update", u })}>View update</button>
      </section>

      <div className="stats3">
        <button className="card kpi on" onClick={() => x.go("results")}><span>Academic performance</span><strong>86.4%</strong><small>+2.1 pts vs previous term</small></button>
        <button className="card kpi" onClick={() => x.go("oversight")}><span>Student attendance</span><strong>91.2%</strong><small>Across 4,820 students</small></button>
        <button className="card kpi" onClick={() => x.go("fees")}><span>Fee collection</span><strong>86.1%</strong><small>₹4.82 Cr of ₹5.60 Cr</small></button>
      </div>

      <div className="dash-grid">
        <section className="card">
          <div className="row-between"><h2>Weekly leadership schedule</h2><strong className="range">24–29 NOV 2026</strong></div>
          <p className="muted s13">Key leadership meetings and institutional commitments this week</p>
          <div className="week">
            {WEEK.map((w, i) => (
              <button key={w.d} className={`day ${day === i ? "on" : ""}`} onClick={() => setDay(i)}>{w.d}</button>
            ))}
            {[0, 1].map((r) => WEEK.map((w, i) => {
              const [t, time, venue] = w.ev[r];
              return (
                <button key={`${r}${i}`} className={`ev ${day === i ? "sel" : ""}`} onClick={() => x.setModal({ k: "record", line: `${t} · ${time} · ${venue}` })}>
                  <strong>{t}</strong><span>{time} ·<br />{venue}</span>
                </button>
              );
            }))}
          </div>
          <p className="muted s13">12 leadership touchpoints · 4 open focus blocks</p>
        </section>

        <section className="card">
          <h2>Institutional analytics</h2>
          <p className="muted s12">A concise view of performance across the college</p>
          <div className="eyebrow mt">LEADERSHIP BRIEF</div>
          {[["Admissions", "Review the next offer round.", "1,240 applications", "admissions"], ["Results", "Focus support on Mechanical and Civil.", "92.6% pass rate", "results"], ["Placements", "Expand outreach for core programmes.", "78.4% placement rate", "placements"]].map(([h, t, v, to], i) => (
            <button key={h} className={`brief ${i === 0 ? "on" : ""}`} onClick={() => x.go(to)}>
              <span><strong>{h}</strong><em>{t}</em></span>
              <b>{v}</b><Ico n="chevR" s={18} />
            </button>
          ))}
        </section>
      </div>

      <div className="desk">
        <div><h2>MD review desk</h2><p className="s14">Decisions, follow-ups and institutional readiness.</p></div>
        <div className="desk-btns">
          <Btn kind="coral" onClick={() => x.go("approvals")}>Review {x.pending} decisions</Btn>
          <Btn onClick={() => x.go("reminders")}>Manage reminders</Btn>
          <Btn onClick={() => x.go("reports")}>Institutional reports</Btn>
        </div>
      </div>
    </>
  );
}

function Actions({ x, prog, review, extra }) {
  return (
    <div className="actions">
      <Btn kind="coral" onClick={() => x.setModal({ k: "programme", which: prog })}>View programme report</Btn>
      <Btn onClick={() => x.openReview(review[1])}>{review[0]}</Btn>
      <Btn onClick={() => x.setModal({ k: "preview" })}>Preview summary</Btn>
    </div>
  );
}

function Admissions({ x }) {
  const [a, setA] = useState(0);
  return (
    <>
      <Title title="Admissions" sub="Institution-wide applications, seat utilisation and enrolment pipeline." />
      <Stat4 active={a} setActive={setA} items={[["Applications", "1,240"], ["Offers issued", "980"], ["Confirmed seats", "742"], ["Enrolled students", "712"]]} />
      <div className="split a">
        <section className="card">
          <div className="eyebrow">01 / INTAKE PIPELINE</div>
          <h2 className="h-lg">Admissions funnel</h2>
          <p className="muted s14">Where applications convert into confirmed seats and enrolments</p>
          <div className="funnel">
            {FUNNEL.map(([l, v], i) => (
              <div key={l} className="f-row">
                <span>{l}</span>
                <div className="f-track"><i className={i === 2 ? "hot" : ""} style={{ width: `${(v / 1240) * 100}%` }} /></div>
                <strong>{v.toLocaleString("en-IN")}</strong>
              </div>
            ))}
          </div>
          <hr /><p className="muted s13">Conversion = confirmed seats ÷ offers issued.</p>
        </section>
        <WatchCard eyebrow="MD WATCH / SEAT ALLOCATION" big="75.8%" line="Offer-to-confirmation conversion · +4.2 pts"
          head="Review capacity before the next offer round" text="Demand is strongest in CSE and ECE. Review capacity allocation before committing to the next intake round."
          rows={[["Seats remaining", "218"], ["Applications vs last cycle", "+14%"], ["Enrolled students", "712"]]} />
      </div>
      <Actions x={x} prog="Admissions" review={["Review seat capacity", "Seat capacity"]} />
    </>
  );
}

function Fees({ x }) {
  const [a, setA] = useState(0);
  return (
    <>
      <Title title="Fees" sub="Collection performance, outstanding dues and finance approvals." />
      <Stat4 active={a} setActive={setA} items={[["Collection rate", "86.1%"], ["Collected", "₹4.82 Cr"], ["Outstanding", "₹78.4 L"], ["Expected fees", "₹5.60 Cr"]]} />
      <div className="split a">
        <section className="card">
          <div className="eyebrow">02 / FINANCIAL HEALTH</div>
          <h2 className="h-lg">Fee realisation</h2>
          <p className="muted s14">Collections against expected fees</p>
          <div className="fee-body">
            <Donut pct={86.1}><strong>86.1%</strong><span>of expected fees</span></Donut>
            <div className="legend">
              {[["Collected", "₹4.82 Cr", "var(--coral)"], ["Outstanding", "₹78.4 L", "var(--gray)"], ["Expected fees", "₹5.60 Cr", "var(--ink)"]].map(([l, v, c]) => (
                <div key={l}><span><i style={{ background: c }} />{l}</span><strong>{v}</strong></div>
              ))}
            </div>
          </div>
          <hr /><p className="muted s13">Collection rate is up 3.8 percentage points versus the prior cycle.</p>
        </section>
        <WatchCard eyebrow="MD WATCH / CASH FLOW" big="₹78.4 L" line="Outstanding dues · 1,898 accounts"
          head="Follow up on ageing balances" text="Collections are ahead of the previous cycle. Prioritise ageing dues and pending concessions."
          rows={[["Approved scholarships", "₹24.6 L"], ["Finance approvals pending", "5"]]} />
      </div>
      <Actions x={x} prog="Fees" review={["Review outstanding dues", "Outstanding dues"]} />
    </>
  );
}

function Results({ x }) {
  const [a, setA] = useState(0);
  return (
    <>
      <Title title="Results" sub="Academic outcomes, semester comparisons and programme-level pass trends." />
      <Stat4 active={a} setActive={setA} items={[["Institutional pass rate", "92.6%"], ["Students appeared", "4,820"], ["Distinctions", "1,128"], ["Backlogs", "356"]]} />
      <div className="split a">
        <section className="card">
          <div className="eyebrow">03 / ACADEMIC OUTCOMES</div>
          <h2 className="h-lg">Programme pass rates</h2>
          <p className="muted s14">Current results by programme, compared with the institutional pass rate</p>
          <DotPlot />
          <p className="muted s13 mt">Vertical line: institutional rate · 92.6%</p>
        </section>
        <WatchCard eyebrow="MD WATCH / ACADEMIC SUPPORT" big="92.6%" line="Institutional pass rate · +2.4 pts"
          head="Target support in Mechanical and Civil" text="Five of six programmes improved. Prioritise support for the two lowest pass rates and track backlog recovery."
          rows={[["Students appeared", "4,820"], ["Distinctions", "1,128"], ["Institutional backlogs", "356"]]} />
      </div>
      <Actions x={x} prog="Results" review={["Review backlogs", "Backlogs"]} />
    </>
  );
}

function Placements({ x }) {
  const [a, setA] = useState(0);
  return (
    <>
      <Title title="Placements" sub="Institution-wide placement outcomes, recruitment progress and package overview." />
      <Stat4 active={a} setActive={setA} items={[["Placement rate", "78.4%"], ["Students placed", "1,160"], ["Offers received", "1,386"], ["Highest package", "₹18.5 LPA"]]} />
      <div className="split a">
        <section className="card">
          <div className="eyebrow">04 / CAREER OUTCOMES</div>
          <h2 className="h-lg">Placement coverage</h2>
          <p className="muted s14">Share of eligible students placed by programme</p>
          <div className="pl">
            <div className="pl-axis">{[0, 25, 50, 75, 100].map((t) => <span key={t} style={{ left: `${t}%` }}>{t}%</span>)}</div>
            {PLACE.map(([n, v]) => (
              <div key={n} className="pl-row">
                <span>{n}</span>
                <div className="pl-track"><i className={v < 70 ? "hot" : ""} style={{ width: `${v}%` }} /></div>
                <strong>{v}%</strong>
              </div>
            ))}
          </div>
          <div className="pl-legend">
            <span><i className="c gray" />Placed</span><span><i className="c coral" />Priority follow-up</span><span><i className="sq" />Eligible cohort</span>
          </div>
        </section>
        <WatchCard eyebrow="MD WATCH / EMPLOYER ENGAGEMENT" big="78.4%" line="Institutional rate · 1,160 of 1,480 eligible"
          head="Expand core-branch employer outreach" text="Recruitment is strongest in CSE and ISE. Focus industry engagement on Mechanical and Civil."
          rows={[["Offers received", "1,386"], ["Average / median package", "₹6.8 / ₹5.9 LPA"], ["Highest package", "₹18.5 LPA"]]} />
      </div>
      <Actions x={x} prog="Placements" review={["Review placement outcomes", "Placement outcomes"]} />
    </>
  );
}

function Reminders({ x }) {
  const [tab, setTab] = useState("active");
  const count = (s) => x.reminders.filter((r) => r.s === s).length;
  const list = x.reminders.filter((r) => r.s === tab);
  const tabs = [["active", "ALL ACTIVE"], ["overdue", "OVERDUE"], ["completed", "COMPLETED"]];
  return (
    <>
      <Title title="Reminders" sub="Track leadership priorities, decisions and follow-ups in one place." right={<Btn kind="coral" className="addbtn" onClick={() => x.setModal({ k: "addReminder" })}>Add reminder</Btn>} />
      <div className="rtabs">
        {tabs.map(([k, l]) => (
          <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}><span>{l}</span><b>{count(k)}</b></button>
        ))}
      </div>
      <div className="rlist">
        {list.map((r) => (
          <div className="card rem" key={r.id}>
            <span className="rem-ico"><Ico n="cal" s={18} /></span>
            <div className="rem-main"><strong>{r.t}</strong><span>{r.d}</span></div>
            <b className="rem-when">{r.when}</b>
            <span className="rem-p">{r.p}</span>
            {r.s === "completed" ? <span className="done-tag">Completed</span> : <Btn onClick={() => x.complete(r.id)}>Mark complete</Btn>}
          </div>
        ))}
        {list.length === 0 && <div className="card"><p className="muted">Nothing here. You are all caught up.</p></div>}
      </div>
    </>
  );
}

function Approvals({ x }) {
  return (
    <>
      <Title eyebrow="MD WORKSPACE / DECISIONS" title="Institutional Approvals" sub="Review high-impact decisions, delegated requests and institutional sign-offs." />
      <div className="strip">
        {[[String(x.pending).padStart(2, "0"), "Pending decisions"], [String(x.high).padStart(2, "0"), "High priority"], [String(x.awaiting).padStart(2, "0"), "Awaiting review"], [String(x.approved), "Approved this month"]].map(([n, l]) => (
          <div key={l}><strong>{n}</strong><span>{l}</span></div>
        ))}
      </div>
      <section className="card">
        <div className="row-between top">
          <div><h2 className="h-md">Decision queue</h2><p className="muted s13">{x.queue.length} requests · High priority first</p></div>
          <Btn onClick={() => x.setModal({ k: "preview" })}>Preview queue export</Btn>
        </div>
        <table className="q">
          <thead><tr><th>REQUEST</th><th>OWNING OFFICE</th><th>PRIORITY</th><th>STATUS</th><th>DECISION ACTIONS</th></tr></thead>
          <tbody>
            {x.queue.map((r) => {
              const decided = r.status === "Approved" || r.status === "Returned";
              return (
                <tr key={r.id}>
                  <td className="rq">{r.name}</td><td>{r.office}</td>
                  <td><span className={`pill ${r.priority === "High" ? "peach" : "sand"}`}>{r.priority}</span></td>
                  <td>{r.status}</td>
                  <td className="acts">
                    <Btn kind="white" onClick={() => x.setModal({ k: "record", line: r.name })}>View</Btn>
                    <Btn kind={r.status === "Awaiting MD" ? "coral" : "sand"} disabled={decided} onClick={() => x.openReview(r.name, (o) => x.decide(r.id, o))}>Review</Btn>
                    <Btn kind="white" onClick={() => x.openClarify(r.name)}>Clarify</Btn>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      <div className="row-between qw">
        <strong>Queue-wide actions</strong>
        <div className="gap-row">
          <Btn kind="white" onClick={() => x.setModal({ k: "record", line: "Decision queue" })}>View queue</Btn>
          <Btn onClick={() => x.openReview("Decision queue")}>Review queue</Btn>
          <Btn kind="white" onClick={() => x.openClarify("Decision queue")}>Request clarification</Btn>
        </div>
      </div>
    </>
  );
}

function Oversight({ x }) {
  const [a, setA] = useState(-1);
  return (
    <>
      <Title eyebrow="MD WORKSPACE / PROGRAMMES" title="Department Oversight" sub="Monitor programme health, leadership actions and institution-wide performance." />
      <div className="strip">
        {[["08", "Programmes"], ["06", "On track"], ["02", "Needs attention"], ["07", "Open actions"]].map(([n, l]) => <div key={l}><strong>{n}</strong><span>{l}</span></div>)}
      </div>
      <h2 className="h-md mt2">Programme health</h2>
      <p className="muted s13">5 programmes · Academic pass rate and attendance</p>
      <div className="pgrid">
        {PROGRAMMES.map(([n, p, at, ok]) => (
          <section key={n} className={`card pcard ${a === n ? "focus" : ""}`}>
            <span className={`pill ${ok ? "sand" : "peach"}`}>{ok ? "On track" : "Needs review"}</span>
            <h3>{n}</h3>
            <div className="pm">
              <div><strong>{p}%</strong><span>Pass rate</span><i className="bar"><b className={ok ? "" : "hot"} style={{ width: `${p}%` }} /></i></div>
              <div><strong>{at}%</strong><span>Attendance</span><i className="bar"><b className={ok ? "" : "hot"} style={{ width: `${at}%` }} /></i></div>
            </div>
            <div className="acts">
              <Btn kind="white" onClick={() => { setA(n); x.setModal({ k: "record", line: n }); }}>View</Btn>
              <Btn kind={ok ? "sand" : "peach"} onClick={() => x.openReview(n)}>Review</Btn>
              <Btn kind="white" onClick={() => x.openClarify(n)}>Clarify</Btn>
            </div>
          </section>
        ))}
        <section className="lead">
          <div className="eyebrow">LEADERSHIP ACTIONS</div>
          <h3>Programme follow-up</h3>
          <p>Review open actions with department leads.</p>
          <div className="lead-btns">
            <Btn kind="white" onClick={() => x.setModal({ k: "record", line: "Programme follow-up summary" })}>View summary</Btn>
            <Btn kind="white" onClick={() => x.setModal({ k: "preview" })}>Preview export</Btn>
            <Btn kind="peach" onClick={() => x.openReview("Programme follow-up")}>Review follow-up</Btn>
            <Btn kind="white" onClick={() => x.openClarify("Programme follow-up")}>Request clarification</Btn>
          </div>
        </section>
      </div>
    </>
  );
}

function Compliance({ x }) {
  return (
    <>
      <Title eyebrow="MD WORKSPACE / COMPLIANCE" title="Compliance & Accreditation" sub="Track statutory submissions, accreditation evidence and institutional readiness." />
      <div className="comp">
        <section className="evid">
          <div className="eyebrow">EVIDENCE READINESS</div>
          <div className="big">34 / 42</div>
          <p className="s16">evidence items ready</p>
          <i className="bar2"><b style={{ width: `${(34 / 42) * 100}%` }} /></i>
          <div className="two"><div><strong>06</strong><span>In progress</span></div><div><strong>02</strong><span>Due this month</span></div></div>
          <hr />
          <h3>Accreditation brief</h3>
          <p className="s13">Check the register, resolve gaps, and preview the summary for leadership.</p>
          <div className="lead-btns">
            <Btn kind="white" onClick={() => x.setModal({ k: "record", line: "Evidence register" })}>View register</Btn>
            <Btn kind="white" onClick={() => x.setModal({ k: "preview" })}>Preview brief</Btn>
            <Btn kind="peach" onClick={() => x.openReview("Evidence status")}>Review status</Btn>
            <Btn kind="white" onClick={() => x.openClarify("Evidence status")}>Request clarification</Btn>
          </div>
        </section>
        <section className="card">
          <h2 className="h-md">Submission timeline</h2>
          <p className="muted s13">5 upcoming milestones · Sorted by due date</p>
          <div className="tl">
            {TIMELINE.map(([d, t, c, s], i) => {
              const ready = s === "Ready";
              return (
                <div className="tl-row" key={t}>
                  <span className="tl-date">{d}</span>
                  <i className={`tl-dot ${ready ? "dark" : ""}`} />
                  <div className="tl-body">
                    <div className="tl-text"><strong>{t}</strong><span>{c}</span></div>
                    <span className={`pill ${ready ? "sand" : "peach"}`}>{s}</span>
                    <div className="acts">
                      <Btn kind="white" onClick={() => x.setModal({ k: "record", line: t })}>View</Btn>
                      <Btn onClick={() => x.openReview(t)}>Review</Btn>
                      <Btn kind="white" onClick={() => x.openClarify(t)}>Clarify</Btn>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </>
  );
}

function Reports({ x }) {
  return (
    <>
      <Title eyebrow="MD WORKSPACE / REPORTS" title="Institutional Reports" sub="Generate leadership-ready summaries for governance and review meetings." />
      <div className="rep">
        <section className="feat">
          <div className="eyebrow">FEATURED · BOARD PACK</div>
          <div className="feat-top"><span className="doc"><i /><i /><i /><i /></span><span className="pill white">Ready</span></div>
          <h2>Monthly institutional review</h2>
          <p className="s14">The latest summary for leadership review.</p>
          <p className="s14 meta">PDF · 12 pages &nbsp;·&nbsp; Updated 24 Nov</p>
          <div className="acts">
            <Btn kind="white" onClick={() => x.setModal({ k: "record", line: "Monthly institutional review" })}>Details</Btn>
            <Btn kind="coral" onClick={() => x.setModal({ k: "preview" })}>Preview report</Btn>
            <Btn kind="white" onClick={() => x.openClarify("Monthly institutional review")}>Clarify</Btn>
          </div>
        </section>
        <section className="card cat">
          <h2 className="h-md">Report catalogue</h2>
          <p className="muted s13">Recently updated reports</p>
          {CATALOGUE.map(([f, n, m]) => (
            <div className="cat-row" key={n}>
              <span className="tag">{f}</span>
              <div className="cat-main"><strong>{n}</strong><span>{m}</span></div>
              <span className="pill sand">Ready</span>
              <div className="acts">
                <Btn kind="white" onClick={() => x.setModal({ k: "record", line: n })}>Details</Btn>
                <Btn onClick={() => x.setModal({ k: "preview" })}>Preview</Btn>
                <Btn kind="white" onClick={() => x.openClarify(n)}>Clarify</Btn>
              </div>
            </div>
          ))}
        </section>
      </div>
      <section className="card ops">
        <div>
          <div className="eyebrow">REPORT OPERATIONS</div>
          <div className="ops-stats">{[["18", "Saved"], ["04", "Scheduled"], ["26", "Exports this month"], ["09", "Templates"]].map(([n, l]) => <div key={l}><strong>{n}</strong><span>{l}</span></div>)}</div>
        </div>
        <div className="gap-row">
          <Btn kind="white" onClick={() => x.setModal({ k: "record", line: "Report catalogue" })}>View catalogue</Btn>
          <Btn kind="white" onClick={() => x.openReview("Report catalogue")}>Review</Btn>
          <Btn kind="white" onClick={() => x.openClarify("Report catalogue")}>Request clarification</Btn>
          <Btn onClick={() => x.setModal({ k: "preview" })}>Preview export</Btn>
        </div>
      </section>
    </>
  );
}

/* =====================================================================
   PHONE PREVIEW (opens from the dashboard)
   ===================================================================== */
function PhonePreview({ x, close }) {
  const [tab, setTab] = useState("dashboard");
  const open = (to) => { close(); x.go(to); };
  const tabs = [["dashboard", "Dashboard", "home"], ["fees", "Fees", "card"], ["admissions", "Admissions", "cap"], ["results", "Results", "chart"], ["more", "More", "dots"]];
  let body;
  if (tab === "dashboard") body = (
    <>
      <div className="eyebrow">INSTITUTIONAL OVERVIEW</div><h1>MD Dashboard</h1><p className="ph-sub">Welcome back, {MD_NAME}.</p>
      <div className="ph-card center"><div className="eyebrow c">INSTITUTIONAL UPDATE</div><strong className="ph-h">Board of Management review</strong><p className="muted">04 Dec 2026 · Leadership briefing</p><Btn onClick={() => x.setModal({ k: "update", u: UPDATES[0] })}>View update</Btn></div>
      <h2 className="ph-h2">Leadership priorities</h2>
      {[["check", `${x.pending} decisions pending`, `${x.high} high priority in the approvals queue`, "approvals"], ["clock", "Leadership reminders", "Academic Council, board and finance", "reminders"], ["file", "Institutional reports", "Governance and board-ready summaries", "reports"]].map(([i, t, s, to]) => (
        <button className="ph-row" key={t} onClick={() => open(to)}><span className="ph-ic"><Ico n={i} s={18} /></span><span><strong>{t}</strong><em>{s}</em></span><Ico n="chevR" s={16} /></button>
      ))}
      <div className="ph-card"><strong className="ph-h">Institutional snapshot</strong><div className="snap"><div><b>86.1%</b>Fees</div><div><b>92.6%</b>Pass rate</div><div><b>78.4%</b>Placements</div></div></div>
    </>
  );
  if (tab === "fees") body = (
    <>
      <div className="eyebrow">FINANCIAL OVERSIGHT</div><h1>Fees</h1><p className="ph-sub">Monitor collections, overdue balances and approvals.</p>
      <div className="ph-card center"><Donut pct={86.1} size={150} stroke={18}><strong>86.1%</strong><span>₹4.82 Cr collected</span></Donut><div className="row-between full"><span>Expected <b>₹5.60 Cr</b></span><span>Pending <b>₹78.4 L</b></span></div></div>
      <div className="ph-note"><strong>MD follow-up</strong><p>Prioritise ageing dues across 1,898 accounts. Five finance approvals are pending.</p></div>
      <Btn kind="coral" className="full" onClick={() => x.setModal({ k: "programme", which: "Fees" })}>View programme report</Btn>
      <Btn kind="white" className="full" onClick={() => x.openReview("Finance approvals")}>Review finance approvals</Btn>
    </>
  );
  if (tab === "admissions") body = (
    <>
      <div className="eyebrow">ENROLMENT OVERSIGHT</div><h1>Admissions</h1><p className="ph-sub">Review offer conversion and confirmed intake.</p>
      <div className="ph-card center"><strong className="ph-h">Intake funnel</strong>
        {FUNNEL.map(([l, v], i) => <div key={l} className={`ph-f ${i === 2 ? "pe" : i === 3 ? "co" : ""}`} style={{ width: `${40 + (v / 1240) * 60}%` }}>{l}<b>{v.toLocaleString("en-IN")}</b></div>)}
        <p className="muted s13">75.8% offer-to-confirmation conversion</p></div>
      <div className="ph-note"><strong>MD follow-up</strong><p>Review seat allocation before the next offer round. CSE and ECE lead application demand.</p></div>
      <Btn kind="coral" className="full" onClick={() => x.setModal({ k: "programme", which: "Admissions" })}>View programme report</Btn>
    </>
  );
  if (tab === "results") body = (
    <>
      <div className="eyebrow">ACADEMIC OUTCOMES</div><h1>Results</h1><p className="ph-sub">Track pass rates and prioritise academic support.</p>
      <div className="ph-card"><strong className="ph-h">Pass rate by programme</strong><p className="muted s13">Latest semester · Overall pass rate 92.6%</p><DotPlot compact /></div>
      <div className="ph-note"><strong>MD follow-up</strong><p>Target backlog support for Mechanical and Civil. Institution-wide total: 356 backlogs.</p></div>
      <Btn kind="coral" className="full" onClick={() => x.setModal({ k: "programme", which: "Results" })}>View programme report</Btn>
    </>
  );
  if (tab === "more") body = (
    <>
      <div className="eyebrow">MD WORKSPACE</div><h1>More modules</h1><p className="ph-sub">Leadership tools and institutional operations</p>
      {MODULES.map(([t, to]) => <button className="ph-row" key={t} onClick={() => open(to)}><span><strong>{t}</strong></span><Ico n="chevR" s={16} /></button>)}
    </>
  );
  return (
    <div className="overlay dark" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="phone">
        <button className="phone-x" onClick={close} aria-label="Close phone preview"><Ico n="close" s={18} /></button>
        <div className="ph-head"><img src={crest} alt="" /><span><strong>SVCE</strong><em>MANAGING DIRECTOR PORTAL</em></span><i className="ph-bell"><Ico n="bell" s={18} /></i><img className="ph-av" src={mdPhoto} alt="" /></div>
        <div className="ph-body">{body}</div>
        <div className="ph-nav">{tabs.map(([k, l, i]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}><Ico n={i} s={18} />{l}</button>)}</div>
      </div>
    </div>
  );
}

/* =====================================================================
   APP
   ===================================================================== */
export default function MdPortal({ onSignOut }) {
  const [page, setPage] = useState("dashboard");
  const [theme, setTheme] = useState("light");
  const [modal, setModal] = useState(null);
  const [phone, setPhone] = useState(false);
  const [profile, setProfile] = useState(false);
  const [bell, setBell] = useState(false);
  const [read, setRead] = useState([]);
  const [toast, setToast] = useState("");
  const [reminders, setReminders] = useState(INITIAL_REMINDERS);
  const [queue, setQueue] = useState(INITIAL_QUEUE);
  const [counts, setCounts] = useState({ pending: 12, high: 4, awaiting: 5, approved: 28 });
  const bellRef = useRef(null);

  useEffect(() => {
    document.body.style.background = theme === "dark" ? "#1a1816" : "#f2eadd";
    return () => { document.body.style.background = ""; };
  }, [theme]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 2600); return () => clearTimeout(t); }, [toast]);
  useEffect(() => {
    const f = (e) => bellRef.current && !bellRef.current.contains(e.target) && setBell(false);
    document.addEventListener("mousedown", f);
    return () => document.removeEventListener("mousedown", f);
  }, []);

  const go = (p) => { setPage(p); setBell(false); setProfile(false); setModal(null); window.scrollTo({ top: 0 }); };
  const closeModal = () => setModal(null);

  const complete = (id) => {
    const r = reminders.find((q) => q.id === id);
    setReminders((rs) => rs.map((q) => (q.id === id ? { ...q, s: "completed" } : q)));
    setToast(`Marked complete · ${r.t}`);
  };

  const decide = (id, outcome) => {
    const item = queue.find((q) => q.id === id);
    setQueue((qs) => qs.map((q) => (q.id === id ? { ...q, status: outcome === "approve" ? "Approved" : "Returned" } : q)));
    setCounts((c) => ({
      pending: Math.max(0, c.pending - 1),
      high: item.priority === "High" ? Math.max(0, c.high - 1) : c.high,
      awaiting: Math.max(0, c.awaiting - 1),
      approved: outcome === "approve" ? c.approved + 1 : c.approved,
    }));
    setToast(outcome === "approve" ? `Approved · ${item.name}` : `Returned for changes · ${item.name}`);
  };

  const x = {
    go, setModal, reminders, complete, queue, decide,
    pending: counts.pending, high: counts.high, awaiting: counts.awaiting, approved: counts.approved,
    openReview: (name, cb) => setModal({ k: "review", name, cb }),
    openClarify: (name) => setModal({ k: "clarify", name }),
  };

  const unread = NOTIFS.map((_, i) => i).filter((i) => !read.includes(i));

  const navOn = NAV_ACTIVE[page] || "more";
  const pages = { dashboard: Dashboard, admissions: Admissions, fees: Fees, results: Results, placements: Placements, reminders: Reminders, approvals: Approvals, oversight: Oversight, compliance: Compliance, reports: Reports };
  const Page = pages[page];

  return (
    <div className="app" data-theme={theme}>
      <style>{CSS}</style>

      {/* ---------- header ---------- */}
      <header className="hdr">
        <button className="brand" onClick={() => go("dashboard")}>
          <img src={crest} alt="" />
          <span><strong>Sri Venkateshwara College of Engineering</strong><em>INSTITUTIONAL ADMINISTRATION / MD PORTAL</em></span>
        </button>
        <div className="hdr-mid">
          {page === "dashboard" && <button className="phone-btn" onClick={() => setPhone(true)}><Ico n="phone" s={18} /> Phone preview</button>}
          <button className="link" onClick={() => go("reminders")}>Reminders</button>
          <button className="explore" onClick={() => setModal({ k: "more" })}>Explore modules</button>
        </div>
        <div className="hdr-right">
          <div className="bell-wrap" ref={bellRef}>
            <button className="bell" onClick={() => setBell(!bell)} aria-label="Notifications"><Ico n="bell" s={22} />{unread.length > 0 && <i className="bdot" />}</button>
            {bell && (
              <div className="notif">
                <div className="n-head">
                  <div><strong>Notifications</strong><small>{unread.length} unread</small></div>
                  <button className="x" onClick={() => setBell(false)} aria-label="Close notifications"><Ico n="close" s={18} /></button>
                </div>
                <button className="mark" onClick={() => setRead(NOTIFS.map((_, i) => i))}>Mark all as read</button>
                {NOTIFS.map(([t, d, w], i) => (
                  <button key={t} className={`n-item ${read.includes(i) ? "" : "unread"}`} onClick={() => setRead((r) => (r.includes(i) ? r : [...r, i]))}>
                    <strong>{t}</strong><span>{d}</span><small>{w}</small>
                  </button>
                ))}
              </div>
            )}
          </div>
          <button className="user" onClick={() => setProfile(true)}>
            <img src={mdPhoto} alt="" />
            <span><strong>{MD_NAME}</strong><em>Managing Director</em></span>
            <Ico n="chevD" s={14} />
          </button>
        </div>
      </header>

      <main className="main"><Page x={x} /></main>

      {/* ---------- bottom nav ---------- */}
      <nav className="bnav" aria-label="Primary">
        {NAV.map(([k, l, i]) => (
          <button key={k} className={navOn === k ? "on" : ""} onClick={() => (k === "more" ? setModal({ k: "more" }) : go(k))}>
            <Ico n={i} s={19} /><span>{l}</span>
          </button>
        ))}
      </nav>

      {/* ---------- profile drawer ---------- */}
      {profile && (
        <div className="overlay drawer-o" onMouseDown={(e) => e.target === e.currentTarget && setProfile(false)}>
          <aside className="drawer" role="dialog" aria-label="My Profile">
            <div className="row-between"><h2>My Profile</h2><button className="x" onClick={() => setProfile(false)} aria-label="Close"><Ico n="close" s={22} /></button></div>
            <div className="id-card"><img src={mdPhoto} alt="" /><div><strong>{MD_NAME}</strong><span>Managing Director</span></div></div>
            <div className="chip"><small>EMPLOYEE ID</small> SVCE-MD-001</div>
            {[["DESIGNATION", "Managing Director"], ["DEPARTMENT", "Institutional Administration"], ["OFFICIAL EMAIL", "md.office@svce.ac.in"], ["OFFICE", "SVCE Main Office · Bengaluru"]].map(([k, v]) => (
              <div className="fld" key={k}><small>{k}</small><strong>{v}</strong></div>
            ))}
            <Btn kind="coral" className="full" onClick={() => { setProfile(false); setModal({ k: "edit" }); }}>Edit profile</Btn>
            <p className="muted s12">Profile changes are reviewed by Institutional Administration.</p>
            <div className="row-between"><strong>Appearance</strong><Seg value={theme} onChange={setTheme} /></div>
            <Btn className="full" onClick={() => { setProfile(false); setModal({ k: "signout" }); }}>Sign out</Btn>
          </aside>
        </div>
      )}

      {phone && <PhonePreview x={x} close={() => setPhone(false)} />}

      {/* ---------- modals ---------- */}
      {modal?.k === "more" && (
        <Modal onClose={closeModal} className="more">
          <div className="row-between top"><div><h2>More modules</h2><p className="m-sub small">Leadership and institutional operations</p></div><button className="sq" onClick={closeModal} aria-label="Close"><Ico n="close" /></button></div>
          <div className="mods">
            {MODULES.map(([t, to]) => <button key={t} onClick={() => go(to)}><span>{t}</span><Ico n="chevR" s={18} /></button>)}
          </div>
        </Modal>
      )}
      {modal?.k === "record" && (
        <Modal onClose={closeModal}><RecordShell line={modal.line}><Btn kind="coral" onClick={closeModal}>Done</Btn></RecordShell></Modal>
      )}
      {modal?.k === "review" && (
        <Modal onClose={closeModal}>
          <RecordShell line={modal.name}>
            <Btn kind="coral" onClick={() => { modal.cb ? modal.cb("approve") : setToast(`Approved · ${modal.name}`); closeModal(); }}>Approve</Btn>
            <Btn onClick={() => { modal.cb ? modal.cb("return") : setToast(`Returned for changes · ${modal.name}`); closeModal(); }}>Return for changes</Btn>
            <Btn onClick={closeModal}>Cancel</Btn>
          </RecordShell>
        </Modal>
      )}
      {modal?.k === "clarify" && <ClarifyModal name={modal.name} close={closeModal} done={(m) => { setToast(m); closeModal(); }} />}
      {modal?.k === "preview" && (
        <Modal onClose={closeModal}>
          <RecordShell line="This prototype previews the report. Downloading is not available here."><Btn kind="coral" onClick={closeModal}>Done</Btn></RecordShell>
        </Modal>
      )}
      {modal?.k === "addReminder" && (
        <AddReminderModal close={closeModal} add={(t) => {
          setReminders((rs) => [{ id: Date.now(), t, d: "Added from your leadership reminders", when: "08 Dec 2026 · 10:00", p: "Medium", s: "active" }, ...rs]);
          setToast(`Reminder added · ${t}`); closeModal();
        }} />
      )}
      {modal?.k === "programme" && <ProgrammeModal which={modal.which} close={closeModal} />}
      {modal?.k === "update" && (
        <Modal onClose={closeModal}>
          <div className="eyebrow">{modal.u.eyebrow}</div>
          <h2 className="h-lg">{modal.u.title}</h2>
          <p className="m-sub"><strong>{modal.u.sub}</strong></p>
          <p className="m-sub">{modal.u.body}</p>
          <div className="m-btns">
            <Btn kind="coral" onClick={() => go(modal.u.a[1])}>{modal.u.a[0]}</Btn>
            <Btn onClick={() => go(modal.u.b[1])}>{modal.u.b[0]}</Btn>
          </div>
        </Modal>
      )}
      {modal?.k === "signout" && (
        <Modal onClose={closeModal}>
          <h2>Sign out of MD Portal?</h2>
          <p className="m-sub">You can sign in again to continue managing your institution.</p>
          <div className="m-btns row"><Btn onClick={closeModal}>Cancel</Btn><Btn kind="coral" onClick={() => { closeModal(); onSignOut(); }}>Sign out</Btn></div>
        </Modal>
      )}
      {modal?.k === "edit" && <EditProfile theme={theme} close={closeModal} save={(t) => { setTheme(t); setModal({ k: "saved" }); }} />}
      {modal?.k === "saved" && (
        <Modal onClose={closeModal}>
          <div className="eyebrow">MD WORKSPACE</div>
          <h2 className="h-lg">Preferences saved</h2>
          <p className="m-sub">Your appearance choice is active in this prototype session.</p>
          <div className="m-btns"><Btn kind="coral" onClick={closeModal}>Done</Btn><Btn onClick={() => { closeModal(); setProfile(true); }}>Back to profile</Btn></div>
        </Modal>
      )}

      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

/* =====================================================================
   STYLES
   ===================================================================== */
const CSS = `
*{box-sizing:border-box;margin:0}
.app{
  --bg:#f2eadd;--card:#fff8ee;--sand:#e8dfd0;--sand2:#f1e9db;--peach:#f9d9cf;--coral:#e9856e;
  --ink:#2a2826;--muted:#6b645d;--line:#e0d6c4;--gray:#78716a;--nav:#2b2a29;--white:#fffcf7;
  font-family:'Inter',system-ui,sans-serif;color:var(--ink);background:var(--bg);min-height:100vh;
  padding:16px 32px 130px;font-size:14px;line-height:1.4;
}
.app[data-theme=dark]{
  --bg:#1a1816;--card:#24211f;--sand:#38332e;--sand2:#2d2a27;--peach:#4d3029;--coral:#e9856e;
  --ink:#f3ede4;--muted:#b0a89d;--line:#403a34;--gray:#9a918a;--nav:#0f0e0d;--white:#2a2724;
}
.app>*{max-width:1360px;margin-left:auto;margin-right:auto}
button{font:inherit;color:inherit;background:none;border:0;cursor:pointer;text-align:left}
button:focus-visible,input:focus-visible{outline:2px solid var(--coral);outline-offset:2px}
h1,h2,h3{font-weight:500}
hr{border:0;border-top:1px solid var(--line);margin:18px 0}
.muted{color:var(--muted)}
.s12{font-size:12px}.s13{font-size:13px}.s14{font-size:14px}.s16{font-size:16px}
.mt{margin-top:14px}.mt2{margin-top:26px}
.eyebrow{font-size:11px;letter-spacing:.09em;font-weight:600;color:var(--muted)}
.eyebrow.c{text-align:center;font-size:10px;color:var(--ink);font-weight:500;letter-spacing:.04em}
.row-between{display:flex;justify-content:space-between;align-items:center;gap:16px}
.row-between.top{align-items:flex-start}
.gap-row{display:flex;gap:12px;flex-wrap:wrap}
.acts{display:flex;gap:8px}

/* buttons */
.btn{padding:10px 18px;border-radius:9px;font-size:13px;font-weight:600;text-align:center;border:1px solid transparent;transition:filter .15s,transform .05s}
.btn:hover:not(:disabled){filter:brightness(.96)}.btn:active:not(:disabled){transform:translateY(1px)}
.btn:disabled{opacity:.5;cursor:default}
.btn.coral{background:var(--coral);color:#2a2826}
.btn.sand{background:var(--sand)}
.btn.white{background:var(--white);border-color:var(--line)}
.btn.peach{background:var(--peach)}
.btn.picked{outline:2px solid var(--coral)}
.btn.full{width:100%;padding:13px}

/* header */
.hdr{display:flex;align-items:center;justify-content:space-between;gap:20px;background:var(--card);border:1px solid var(--line);border-radius:20px;padding:10px 18px;height:66px}
.brand{display:flex;align-items:center;gap:12px}
.brand img{width:44px;height:44px;object-fit:contain}
.brand strong{display:block;font-size:16px;font-weight:500}
.brand em{font-style:normal;font-size:10.5px;font-weight:600;letter-spacing:.02em}
.hdr-mid{display:flex;align-items:center;gap:16px;margin-left:auto}
.phone-btn{display:flex;align-items:center;gap:8px;background:var(--sand);padding:9px 13px;border-radius:9px;font-size:13px;font-weight:600}
.link{font-size:13px;padding:8px 6px}.link:hover{color:var(--coral)}
.explore{width:228px;background:var(--sand);border:1px solid var(--line);border-radius:9px;padding:11px 14px;font-size:12.5px}
.hdr-right{display:flex;align-items:center;gap:22px;margin-left:12px}
.bell-wrap{position:relative}
.bell{position:relative;width:36px;height:36px;display:grid;place-items:center;border-radius:10px}
.bell:hover{background:var(--sand)}
.bdot{position:absolute;top:6px;right:8px;width:7px;height:7px;border-radius:50%;background:var(--coral)}
.user{display:flex;align-items:center;gap:10px}
.user img{width:38px;height:38px;border-radius:50%;object-fit:cover;object-position:top}
.user strong{display:block;font-size:12px;font-weight:600}
.user em{font-style:normal;font-size:11px;color:var(--muted)}
.user span{margin-right:8px}
.notif{position:absolute;right:-6px;top:48px;width:400px;background:var(--card);border:1px solid var(--line);border-radius:18px;padding:18px;z-index:40;box-shadow:0 18px 40px rgba(40,30,20,.2);max-height:76vh;overflow:auto}
.n-head{display:flex;justify-content:space-between;align-items:flex-start}
.n-head strong{font-size:17px;font-weight:600;display:block}.n-head small{color:var(--muted);font-size:12px}
.x{width:32px;height:32px;display:grid;place-items:center;border-radius:8px}.x:hover{background:var(--sand)}
.mark{font-size:12px;font-weight:600;text-decoration:underline;margin:8px 0 10px;color:var(--ink)}
.n-item{display:block;width:100%;padding:12px 12px 12px 22px;border-radius:12px;position:relative}
.n-item:hover{background:var(--sand2)}
.n-item strong{display:block;font-size:13px;font-weight:600}
.n-item span{display:block;font-size:12.5px;color:var(--muted);margin:2px 0}
.n-item small{font-size:11.5px;color:var(--muted)}
.n-item.unread::before{content:"";position:absolute;left:8px;top:18px;width:7px;height:7px;border-radius:50%;background:var(--coral)}

/* titles */
.main{margin-top:14px}
.title-row{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;margin-bottom:12px}
.title{border-left:3px solid var(--coral);padding-left:14px}
.title.plain{border:0;padding:0}
.title h1{font-size:30px;line-height:1.15;font-weight:500}
.title.plain h1{font-size:34px}
.title p{margin-top:6px;font-size:14px}
.title .eyebrow{margin-bottom:8px;letter-spacing:.14em}
.addbtn{margin-top:4px}

/* cards */
.card{background:var(--card);border:1px solid var(--line);border-radius:20px;padding:20px}
.card h2{font-size:20px}
.h-lg{font-size:30px!important;font-weight:500;margin:10px 0 4px}
.h-md{font-size:26px!important;font-weight:500}

/* dashboard */
.banner{position:relative;background:var(--sand);border:1px solid var(--line);border-radius:18px;padding:8px 20px 10px;text-align:center;margin-bottom:12px;min-height:62px}
.banner strong{display:block;font-size:14px;font-weight:600;margin-top:2px}
.dots{display:flex;gap:16px;justify-content:center;margin-top:4px}
.dots button{width:7px;height:7px;border-radius:50%;background:var(--gray);padding:0}
.dots button.on{width:16px;border-radius:4px;background:var(--coral);outline:1px solid var(--gray)}
.view{position:absolute;right:20px;top:50%;transform:translateY(-50%);padding:10px 18px}
.stats3{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-bottom:12px}
.kpi{padding:10px 16px;height:78px;display:block;text-align:left}
.kpi.on{background:var(--sand)}
.kpi span{display:block;font-size:11px;font-weight:500;color:var(--muted)}
.kpi strong{display:block;font-size:24px;font-weight:500;line-height:1.2}
.kpi small{font-size:9.5px;color:var(--muted)}
.kpi:hover{filter:brightness(.97)}
.dash-grid{display:grid;grid-template-columns:1.22fr 1fr;gap:20px}
.range{font-size:12px;font-weight:600}
.dash-grid h2{font-size:18px}
.week{display:grid;grid-template-columns:repeat(6,1fr);gap:10px;margin:18px 0 14px}
.day{background:var(--sand);border-radius:9px;padding:10px 0;text-align:center;font-size:12px;font-weight:600}
.day.on{background:var(--coral);color:#2a2826}
.ev{background:var(--sand);border:1px solid var(--line);border-radius:9px;padding:11px;min-height:104px;display:flex;flex-direction:column;justify-content:space-between}
.ev.sel{border-color:var(--coral)}
.ev strong{font-size:11.5px;font-weight:600}.ev span{font-size:10.5px;color:var(--muted)}
.ev:hover{filter:brightness(.97)}
.brief{display:flex;align-items:center;gap:12px;width:100%;background:var(--sand2);border-radius:14px;padding:14px 16px;margin-top:10px}
.brief.on{background:var(--sand)}
.brief:hover{background:var(--sand)}
.brief span{flex:1}.brief strong{display:block;font-size:16px;font-weight:600}.brief em{font-style:normal;font-size:12.5px;color:var(--muted)}
.brief b{font-size:19px;font-weight:600}
.desk{display:flex;justify-content:space-between;align-items:center;gap:24px;margin-top:26px;padding:0 4px}
.desk h2{font-size:20px}
.desk-btns{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;width:740px}
.desk-btns .btn{padding:13px}

/* module pages */
.stats4{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-bottom:16px}
.mstat{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:14px 18px;height:78px}
.mstat.on{background:var(--sand)}
.mstat span{display:block;font-size:13px;color:var(--muted)}
.mstat strong{font-size:28px;font-weight:500;line-height:1.2}
.mstat:hover{filter:brightness(.97)}
.split.a{display:grid;grid-template-columns:1.78fr 1fr;gap:20px;margin-bottom:16px}
.card .eyebrow{font-size:10.5px}
.actions{display:flex;gap:16px}
.actions .btn{padding:12px 22px;min-width:240px}
.watch{padding:22px}
.watch .big{font-size:56px;font-weight:500;line-height:1.1;margin:10px 0 4px;letter-spacing:-.01em}
.watch-line{font-size:15px;font-weight:500}
.watch h3{font-size:19px;font-weight:600}
.watch-text{font-size:14.5px;margin:4px 0 22px}
.watch-rows div{display:flex;justify-content:space-between;padding:12px 0;border-top:1px solid var(--line);font-size:14px}
.funnel{margin-top:44px;display:flex;flex-direction:column;gap:22px}
.f-row{display:grid;grid-template-columns:148px 1fr 110px;align-items:center;font-size:15px}
.f-row strong{text-align:right;font-size:21px;font-weight:500;padding-right:8px}
.f-track{display:flex;justify-content:center}
.f-track i{display:block;height:32px;border-radius:8px;background:var(--gray);border:1px solid var(--line)}
.f-track i.hot{background:var(--coral)}
.card hr{margin:26px 0 14px}
.fee-body{display:flex;align-items:center;gap:90px;padding:28px 40px 20px}
.donut{position:relative;flex-shrink:0}
.donut-in{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center}
.donut-in strong{font-size:46px;font-weight:500;line-height:1.1}.donut-in span{font-size:15px;color:var(--muted)}
.legend{flex:1;max-width:350px}
.legend div{display:flex;justify-content:space-between;align-items:center;padding:20px 0;border-bottom:1px solid var(--line);font-size:16px}
.legend div:last-child{border:0}
.legend i{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:12px}
.legend strong{font-size:22px;font-weight:500}

/* dot plot */
.dotplot{position:relative;margin:34px 0 0;padding:0}
.dp-plot{position:absolute;left:173px;right:100px;top:0}
.vl{position:absolute;top:0;bottom:0;width:1px;background:var(--line)}
.hl{position:absolute;left:0;right:0;height:1px;background:var(--line)}
.inst{position:absolute;top:-6px;bottom:-6px;width:2px;margin-left:-1px;background:var(--coral);z-index:1}
.dot{position:absolute;width:13px;height:13px;border-radius:50%;background:var(--gray);transform:translate(-50%,-50%);z-index:2}
.dot.hot{background:var(--coral)}
.dp-axis{position:absolute;left:0;right:0;top:100%;margin-top:12px;font-size:12px;color:var(--muted)}
.dp-axis span{position:absolute;transform:translateX(-50%)}
.dp-label{position:absolute;left:0;transform:translateY(-50%);font-size:15px}
.dp-val{position:absolute;right:0;transform:translateY(-50%);font-size:15px;font-weight:600}
.dotplot.compact .dp-plot{left:72px;right:56px}
.dotplot.compact .dp-label,.dotplot.compact .dp-val{font-size:12px}
.dotplot.compact .dp-axis span{font-size:10px}
.dotplot.compact .dot{width:11px;height:11px}

/* placements */
.pl{margin-top:30px;position:relative;padding-top:24px}
.pl-axis{position:absolute;top:0;left:166px;right:100px;height:16px;font-size:12px;color:var(--muted)}
.pl-axis span{position:absolute;transform:translateX(-50%)}
.pl-row{display:grid;grid-template-columns:166px 1fr 100px;align-items:center;height:36.5px;font-size:15px}
.pl-row strong{text-align:right;font-size:15px;font-weight:600}
.pl-track{height:20px;background:var(--sand);border-radius:6px;border:1px solid var(--line);overflow:hidden}
.pl-track i{display:block;height:100%;background:var(--gray);border-radius:6px 0 0 6px}
.pl-track i.hot{background:var(--coral)}
.pl-legend{display:flex;gap:42px;margin-top:20px;font-size:13px;color:var(--muted)}
.pl-legend i{display:inline-block;width:11px;height:11px;margin-right:9px;vertical-align:-1px}
.pl-legend .c{border-radius:50%}.pl-legend .gray{background:var(--gray)}.pl-legend .coral{background:var(--coral)}
.pl-legend .sq{background:var(--sand);border-radius:3px;border:1px solid var(--line)}

/* reminders */
.rtabs{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;margin-bottom:20px}
.rtabs button{display:flex;justify-content:space-between;background:var(--sand);padding:10px 16px;border-radius:10px;font-size:11px;font-weight:600;letter-spacing:.03em;align-items:center}
.rtabs button.on{background:var(--peach)}
.rtabs b{font-size:14px;font-weight:400}
.rlist{display:flex;flex-direction:column;gap:18px}
.rem{display:grid;grid-template-columns:40px 1fr 190px 120px 150px;align-items:center;gap:18px;padding:30px 28px 30px 18px;min-height:100px}
.rem-ico{width:40px;height:40px;background:var(--sand);border-radius:10px;border:1px solid var(--line);display:grid;place-items:center}
.rem-main strong{display:block;font-size:14px;font-weight:600}.rem-main span{font-size:12px}
.rem-when{font-size:12px;text-align:left;margin-left:-60px}
.rem-p{font-size:12px;color:var(--muted)}
.done-tag{font-size:12px;color:var(--muted);text-align:center}

/* strips */
.strip{display:grid;grid-template-columns:repeat(4,1fr);background:var(--sand);border-radius:20px;padding:18px 0;margin-bottom:22px}
.strip div{display:flex;align-items:center;gap:26px;padding:6px 26px;border-left:1px solid var(--line)}
.strip div:first-child{border:0}
.strip strong{font-size:28px;font-weight:400}.strip span{font-size:16px}

/* approvals */
.q{width:100%;border-collapse:collapse;margin-top:14px}
.q th{background:var(--sand);text-align:left;font-size:11px;letter-spacing:.09em;font-weight:600;padding:12px 14px}
.q th:first-child{border-radius:8px 0 0 8px}.q th:last-child{border-radius:0 8px 8px 0}
.q td{padding:12px 14px;font-size:14.5px}
.q tbody tr:nth-child(even){background:var(--sand2)}
.q .rq{font-size:17px;font-weight:500}
.q .acts{display:flex}
.q .btn{padding:11px 20px}
.pill{display:inline-block;padding:5px 12px;border-radius:999px;font-size:12px;font-weight:500}
.pill.peach{background:var(--peach)}.pill.sand{background:var(--sand)}.pill.white{background:var(--white)}
.qw{margin-top:20px;padding:0 4px}

/* oversight */
.pgrid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-top:14px}
.pcard{padding:14px 16px}
.pcard.focus{border-color:var(--coral)}
.pcard h3{font-size:16px;font-weight:500;margin:10px 0 8px}
.pm{display:grid;grid-template-columns:1fr 1fr;gap:26px;margin-bottom:14px}
.pm strong{font-size:26px;font-weight:500;margin-right:8px}.pm span{font-size:12.5px}
.bar{display:block;height:4px;background:var(--sand);border-radius:3px;margin-top:6px;overflow:hidden}
.bar b{display:block;height:100%;background:var(--ink);border-radius:3px}.bar b.hot{background:var(--coral)}
.lead{background:var(--sand);border-radius:20px;padding:18px 16px}
.lead h3{font-size:24px;font-weight:500;margin:8px 0 6px}.lead p{font-size:14px}
.lead-btns{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:14px}
.lead-btns .btn{padding:12px 8px}

/* compliance */
.comp{display:grid;grid-template-columns:380px 1fr;gap:20px}
.evid{background:var(--sand);border-radius:24px;padding:24px 22px}
.evid .big{font-size:56px;font-weight:500;margin:20px 0 4px;line-height:1.1}
.bar2{display:block;height:10px;background:var(--line);border-radius:6px;margin:16px 0 22px;overflow:hidden}
.bar2 b{display:block;height:100%;background:var(--coral);border-radius:6px}
.two{display:flex;gap:70px}.two strong{display:block;font-size:26px;font-weight:400}.two span{font-size:14px}
.evid h3{font-size:22px;font-weight:500;margin-bottom:8px}
.evid hr{border-color:var(--gray);opacity:.35}
.tl{margin-top:16px;position:relative}
.tl-row{display:grid;grid-template-columns:84px 24px 1fr;align-items:start;position:relative}
.tl-date{font-size:12px;font-weight:600;padding-top:6px}
.tl-dot{width:11px;height:11px;border-radius:50%;background:var(--coral);margin-top:8px;position:relative;z-index:2}
.tl-dot.dark{background:var(--ink)}
.tl-row::before{content:"";position:absolute;left:89px;top:0;bottom:0;width:2px;background:var(--line)}
.tl-row:first-child::before{top:14px}.tl-row:last-child::before{bottom:calc(100% - 14px)}
.tl-body{display:grid;grid-template-columns:1fr auto 270px;align-items:center;gap:16px;padding:0 0 18px;margin-bottom:18px;border-bottom:1px solid var(--line);margin-top:-2px}
.tl-row:last-child .tl-body{border:0}
.tl-text strong{display:block;font-size:19px;font-weight:500}.tl-text span{font-size:13.5px}
.tl-body .acts .btn{padding:11px 16px}

/* reports */
.rep{display:grid;grid-template-columns:440px 1fr;gap:20px;margin-bottom:20px}
.feat{background:var(--sand);border-radius:24px;padding:24px 22px}
.feat-top{display:flex;gap:12px;align-items:flex-start;margin:20px 0 38px}
.doc{width:56px;height:80px;background:var(--card);border-radius:8px;padding:12px 10px;display:flex;flex-direction:column;gap:6px}
.doc i{display:block;height:3px;background:var(--line);border-radius:2px}.doc i:first-child{background:var(--coral);width:50%}
.feat h2{font-size:30px;font-weight:500;margin-bottom:12px}
.feat .meta{margin:14px 0 28px}
.cat{padding:22px}
.cat-row{display:grid;grid-template-columns:44px 1fr 70px 300px;align-items:center;gap:16px;padding:16px 10px;border-radius:10px}
.cat-row:nth-of-type(odd){background:var(--sand)}
.cat h2+p+.cat-row{margin-top:6px}
.tag{background:var(--sand);border-radius:999px;padding:5px 10px;font-size:11.5px;font-weight:600;text-align:center}
.cat-row:nth-of-type(odd) .tag{background:var(--sand2)}
.cat-main strong{display:block;font-size:17px;font-weight:500}.cat-main span{font-size:13.5px}
.ops{display:flex;justify-content:space-between;align-items:flex-end;padding:20px 22px;gap:20px}
.ops-stats{display:flex;gap:56px;margin-top:10px}
.ops-stats strong{display:block;font-size:28px;font-weight:400}.ops-stats span{font-size:14px}

/* bottom nav */
.bnav{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);width:868px;max-width:calc(100% - 32px)!important;display:grid;grid-template-columns:repeat(5,1fr);gap:8px;background:var(--nav);border-radius:20px;padding:6px 6px;z-index:30;box-shadow:0 10px 28px rgba(30,24,18,.3)}
.bnav button{display:flex;flex-direction:column;align-items:center;gap:4px;color:#f3ede4;font-size:12px;padding:9px 0;border-radius:12px;font-weight:500}
.bnav button.on{background:var(--peach);color:#2a2826}
.bnav button:hover:not(.on){background:rgba(255,255,255,.08)}

/* overlays & modals */
.overlay{position:fixed;inset:0;background:rgba(30,26,22,.42);z-index:60;display:grid;place-items:center;padding:20px;overflow:auto;max-width:none!important}
.overlay.dark{background:rgba(30,26,22,.55)}
.modal{width:636px;max-width:100%;background:var(--card);border-radius:20px;padding:30px;position:relative}
.modal.wide{width:1158px}
.modal h2{font-size:22px;font-weight:500}
.modal .h-lg{font-size:30px!important}
.m-sub{font-size:14.5px;margin:20px 0 14px}.m-sub.small{font-size:13px;margin:6px 0 0;color:var(--muted)}
.m-line{font-size:14.5px;font-weight:600;margin:0 0 14px}
.m-btns{display:flex;flex-direction:column;gap:20px;margin-top:6px}
.m-btns.row{flex-direction:row;gap:16px}.m-btns.row .btn{flex:1}
.m-btns .btn{padding:13px}
.m-foot{margin-top:20px;font-size:10px;color:var(--muted);letter-spacing:.03em;padding-bottom:48px}
.m-right{display:flex;justify-content:flex-end;margin-top:26px}.m-right.gap{gap:14px}
.rtbl{width:100%;border-collapse:separate;border-spacing:0 6px;margin-top:22px;font-size:14px}
.rtbl th{background:var(--sand);text-align:left;padding:10px 8px;font-weight:600;font-size:13px}
.rtbl th:first-child{border-radius:8px 0 0 8px}.rtbl th:last-child{border-radius:0 8px 8px 0}
.rtbl td{padding:13px 8px}
.rtbl tbody tr:nth-child(odd) td{background:var(--sand)}
.rtbl td:first-child{font-weight:600;border-radius:8px 0 0 8px}.rtbl td:last-child{border-radius:0 8px 8px 0}
.modal.more{width:560px}
.mods{display:flex;flex-direction:column;gap:12px;margin-top:22px}
.mods button{display:flex;justify-content:space-between;align-items:center;background:var(--sand2);border:1px solid var(--line);border-radius:12px;padding:16px 18px;font-size:15px;font-weight:500}
.mods button:hover{background:var(--sand)}
.sq{width:44px;height:44px;border-radius:12px;background:var(--sand);display:grid;place-items:center}
.modal.edit{width:675px;border-radius:24px}
.edit-head{display:flex;justify-content:space-between;gap:16px;margin-bottom:18px}
.id-card{display:flex;align-items:center;gap:16px;background:var(--sand);border:1px solid var(--line);border-radius:16px;padding:10px}
.id-card img{width:58px;height:70px;border-radius:10px;object-fit:cover;object-position:top}
.id-card strong{display:block;font-size:17px;font-weight:500}.id-card span{font-size:13px;color:var(--muted)}
.modal.edit .row-between{margin:20px 0 14px}.modal.edit h3{font-size:20px;font-weight:500}
.form-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px 24px}
.form-grid label{font-size:11px;font-weight:600;letter-spacing:.05em;display:flex;flex-direction:column;gap:6px}
.form-grid .span2{grid-column:span 2}
.form-grid input{padding:12px 14px;border:1px solid var(--line);background:var(--sand2);border-radius:8px;font:inherit;font-size:14px;letter-spacing:0;color:var(--ink)}
.modal.edit hr{margin:18px 0}
.seg{display:flex;gap:4px;background:var(--sand);padding:4px;border-radius:12px;border:1px solid var(--line)}
.seg button{padding:8px 22px;border-radius:9px;font-size:13px;font-weight:600;background:var(--white);min-width:80px;text-align:center}
.seg button.on{background:var(--peach)}

/* drawer */
.drawer-o{display:block;padding:0}
.drawer{position:absolute;right:16px;top:16px;bottom:16px;width:400px;overflow:auto;background:var(--card);border:1px solid var(--line);border-radius:22px;padding:28px 30px;display:flex;flex-direction:column;gap:0}
.drawer h2{font-size:20px;font-weight:500}
.drawer .id-card{margin:22px -10px 14px;padding:10px}
.drawer .id-card img{width:70px;height:86px}
.chip{background:var(--sand);border:1px solid var(--line);border-radius:8px;padding:14px;font-size:12px;font-weight:600;margin-bottom:22px}
.chip small{font-weight:700;margin-right:6px;font-size:11.5px}
.fld{margin-bottom:22px}.fld small{display:block;font-size:11px;font-weight:600;letter-spacing:.05em;color:var(--muted);margin-bottom:8px}
.fld strong{font-size:16.5px;font-weight:500}
.drawer .btn.full{margin:4px 0 14px}.drawer .muted{margin-bottom:18px}
.drawer .row-between{margin-bottom:12px}

/* auth */
.auth{min-height:90vh;display:grid;place-items:center}
.auth-card{background:var(--card);border:1px solid var(--line);border-radius:24px;padding:44px 48px;width:520px;max-width:100%;display:flex;flex-direction:column;align-items:center;text-align:center;gap:14px}
.auth-card img{width:70px;height:70px;object-fit:contain}
.auth-card h2{font-size:26px;font-weight:500}.auth-card p{color:var(--muted)}
.auth-card .btn{margin-top:10px;padding:13px 28px}

.toast{position:fixed;top:24px;left:50%;transform:translateX(-50%);background:var(--nav);color:#f3ede4;padding:12px 20px;border-radius:12px;font-size:13px;z-index:90;box-shadow:0 10px 30px rgba(20,16,12,.3)}

/* phone preview */
.phone{position:relative;width:390px;height:min(820px,92vh);background:var(--bg);border-radius:44px;border:10px solid #1f1d1b;display:flex;flex-direction:column;overflow:hidden}
.phone-x{position:absolute;right:12px;top:12px;z-index:5;width:30px;height:30px;border-radius:50%;background:var(--sand);display:grid;place-items:center}
.ph-head{display:flex;align-items:center;gap:10px;background:var(--card);padding:30px 16px 12px;border-bottom:1px solid var(--line)}
.ph-head img:first-child{width:34px;height:34px;object-fit:contain}
.ph-head span{flex:1}.ph-head strong{display:block;font-size:15px;font-weight:700}.ph-head em{font-style:normal;font-size:9px;font-weight:600;letter-spacing:.03em;color:var(--muted)}
.ph-bell{width:36px;height:36px;background:var(--sand);border-radius:10px;display:grid;place-items:center;margin-right:26px}
.ph-av{width:36px;height:36px;border-radius:10px;object-fit:cover;object-position:top;position:absolute;right:50px}
.ph-body{flex:1;overflow:auto;padding:18px 16px}
.ph-body h1{font-size:28px;font-weight:700;margin:6px 0}
.ph-sub{color:var(--muted);font-size:13px;margin-bottom:16px}
.ph-card{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:16px;margin:12px 0;display:flex;flex-direction:column;gap:8px}
.ph-card.center{align-items:center;text-align:center}
.ph-h{font-size:17px;font-weight:700}.ph-h2{font-size:18px;font-weight:600;margin:18px 0 8px}
.ph-row{display:flex;align-items:center;gap:12px;width:100%;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px;margin-bottom:8px}
.ph-row span:nth-child(2){flex:1}.ph-row strong{display:block;font-size:14px;font-weight:600}.ph-row em{font-style:normal;font-size:12px;color:var(--muted)}
.ph-ic{width:34px;height:34px;background:var(--sand);border-radius:9px;display:grid;place-items:center}
.snap{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:6px}
.snap div{background:var(--sand);border-radius:10px;padding:10px 4px;text-align:center;font-size:11px}.snap b{display:block;font-size:17px;font-weight:600}
.ph-note{background:var(--sand);border-radius:14px;padding:12px 14px;margin:10px 0;border-left:3px solid var(--coral)}
.ph-note strong{font-size:14px}.ph-note p{font-size:12.5px;color:var(--muted)}
.ph-body .btn.full{margin-top:8px}
.ph-f{background:var(--sand);border-radius:12px;padding:8px;font-size:12px;display:flex;flex-direction:column;align-items:center}.ph-f b{font-size:18px}
.ph-f.pe{background:var(--peach)}.ph-f.co{background:var(--coral)}
.row-between.full{width:100%;font-size:13px}
.ph-nav{display:grid;grid-template-columns:repeat(5,1fr);background:var(--card);border-top:1px solid var(--line);padding:8px 6px 14px}
.ph-nav button{display:flex;flex-direction:column;align-items:center;gap:3px;font-size:10.5px;font-weight:500;padding:7px 0;border-radius:12px}
.ph-nav button.on{background:var(--peach)}

@media (max-width:1180px){
  .app{padding:12px 16px 130px}
  .dash-grid,.split.a,.comp,.rep{grid-template-columns:1fr}
  .stats4{grid-template-columns:repeat(2,1fr)}
  .hdr-mid .link{display:none}.explore{width:170px}
  .desk{flex-direction:column;align-items:flex-start}.desk-btns{width:100%}
  .tl-body{grid-template-columns:1fr}
  .cat-row{grid-template-columns:44px 1fr 70px}.cat-row .acts{grid-column:1/-1}
  .rem{grid-template-columns:40px 1fr 150px}
}
`;
