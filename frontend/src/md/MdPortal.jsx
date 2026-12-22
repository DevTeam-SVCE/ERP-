import React, { useEffect, useState } from "react";
import { BarChart3, Bell, Briefcase, Building2, CheckSquare, FileText, GraduationCap, Home, ShieldCheck, User, UserPen, Users } from "lucide-react";
import "./md.css";
import AppLayout from "../ui/AppLayout";
import { SampleBanner, Toast, useToast } from "../ui/components";
import { useTheme } from "../theme";

// lucide icons for the shared menu (the page bodies keep their own Ico set)
const LUCIDE = { home: Home, brief: Briefcase, users: Users, chart: BarChart3, approvals: CheckSquare, oversight: Building2, compliance: ShieldCheck, reports: FileText, placements: GraduationCap, reminders: Bell };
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
  const [theme, , setTheme] = useTheme(); // app-wide light / dark mode
  const [modal, setModal] = useState(null);
  const [phone, setPhone] = useState(false);
  const [profile, setProfile] = useState(false);
  const [read, setRead] = useState([]);
  const [toast, setToast] = useToast(2600);
  const [reminders, setReminders] = useState(INITIAL_REMINDERS);
  const [queue, setQueue] = useState(INITIAL_QUEUE);
  const [counts, setCounts] = useState({ pending: 12, high: 4, awaiting: 5, approved: 28 });

  const go = (p) => { setPage(p); setProfile(false); setModal(null); window.scrollTo({ top: 0 }); };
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

  const navItem = ([k, l, i]) => ({ key: k, label: l, icon: LUCIDE[i], active: navOn === k, onSelect: () => go(k) });
  const moreItems = MODULES.map(([t, to]) => ({ key: to, label: t, icon: LUCIDE[to], active: page === to, onSelect: () => go(to) }));
  const find = (q) => {
    const t = q.toLowerCase();
    return [...NAV.filter(([k]) => k !== "more").map(([k, l]) => [l, k]), ...MODULES]
      .filter(([l]) => l.toLowerCase().includes(t))
      .map(([label, to]) => ({ key: to, label, hint: "Page", onSelect: () => go(to) }));
  };

  return (
    <AppLayout
      portal="MD Portal"
      onHome={() => go("dashboard")}
      nav={NAV.filter(([k]) => k !== "more").map(navItem)}
      more={moreItems}
      moreActive={navOn === "more"}
      search={{ placeholder: "Search your workspace", find }}
      notifications={{
        sample: true,
        unread: unread.length,
        onMarkAll: () => setRead(NOTIFS.map((_, i) => i)),
        items: NOTIFS.map(([t, d, w], i) => ({ key: t, title: t, text: d, when: w, unread: !read.includes(i), onSelect: () => setRead((r) => (r.includes(i) ? r : [...r, i])) })),
      }}
      profile={{
        name: MD_NAME,
        sub: "Managing Director",
        photo: mdPhoto,
        details: [["Employee ID", "SVCE-MD-001"], ["Department", "Institutional Administration"], ["Official email", "md.office@svce.ac.in"], ["Office", "SVCE Main Office · Bengaluru"]],
        note: "Profile changes are reviewed by Institutional Administration.",
        items: [
          { key: "profile", label: "My Profile", icon: User, onSelect: () => setProfile(true) },
          { key: "edit", label: "Edit profile", icon: UserPen, onSelect: () => setModal({ k: "edit" }) },
        ],
      }}
      onLogout={() => setModal({ k: "signout" })}
      banner={<SampleBanner>The MD portal is not connected to the backend yet. Nothing here is real data.</SampleBanner>}
    >
    <div className="mp">
      {page === "dashboard" && (
        <div className="page-tools">
          <button className="phone-btn" onClick={() => setPhone(true)}><Ico n="phone" s={18} /> Phone preview</button>
          <button className="phone-btn" onClick={() => go("reminders")}>Reminders</button>
          <button className="phone-btn" onClick={() => setModal({ k: "more" })}>Explore modules</button>
        </div>
      )}
      <Page x={x} />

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

    </div>
      <Toast message={toast} />
    </AppLayout>
  );
}
