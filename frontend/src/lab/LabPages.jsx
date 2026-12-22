import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowDown, ArrowRight, Calendar, CalendarCheck, Check, ChevronDown, Plus, Search } from "lucide-react";
import { useLab } from "./LabContext";
import { PREF_LABELS, downloadCSV } from "./labData";
import { useApp } from "../store";
import { sampleOnly } from "../ui/components";

/* ---------- small helpers ---------- */
const HOT = ["High", "Overdue", "Needs repair", "Update reminder", "New request"];
const Tag = ({ s }) => <span className={`tag ${HOT.includes(s) ? "hot" : ""}`}>{s}</span>;

function Page({ title, sub, action, children }) {
  return (
    <>
      <div className="lb-title">
        <div><h1>{title}</h1><p className="muted">{sub}</p></div>
        {action}
      </div>
      {children}
    </>
  );
}
const Stats = ({ items }) => (
  <div className="lb-stats">
    {items.map(([n, l]) => (<div className="lb-stat" key={l}><strong>{n}</strong><span>{l}</span></div>))}
  </div>
);
const pad = (n) => String(n).padStart(2, "0");
const Table = ({ head, children }) => (
  <div className="lb-tablewrap">
    <table className="lb-table">
      <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{children}</tbody>
    </table>
  </div>
);
const Tabs = ({ items, value, onChange }) => (
  <div className="lb-tabs" role="tablist">
    {items.map(([k, label]) => (
      <button key={k} role="tab" aria-selected={value === k} className={`lb-pill ${value === k ? "on" : ""}`} onClick={() => onChange(k)}>{label}</button>
    ))}
  </div>
);
const LABS = ["CSE Lab 1", "CSE Lab 2", "CSE Lab 3", "CSE Lab 4"];

function useForms() {
  const { openModal, addAsset, addTicket, issueLoan, addAllocation } = useLab();
  const F = (title, sub, fields, submit, onSubmit) => openModal("form", { title, sub, fields, submit, onSubmit });
  return {
    addEquipment: () => F("Add equipment", "Register a new asset in the inventory.", [
      { name: "name", label: "Equipment name", placeholder: "e.g. HP ProDesk 400", required: true },
      { name: "cat", label: "Category", type: "select", options: ["Desktop", "Projector", "Networking", "Power", "Accessory", "Kit"] },
      { name: "lab", label: "Location", type: "select", options: LABS },
    ], "Add equipment", addAsset),
    reportIssue: () => F("Report an issue", "Log a maintenance ticket for a lab.", [
      { name: "issue", label: "Issue", placeholder: "e.g. Display flickering · Dell OptiPlex 7010", required: true },
      { name: "lab", label: "Location", type: "select", options: LABS },
      { name: "priority", label: "Priority", type: "select", options: ["High", "Medium", "Low"] },
    ], "Report issue", addTicket),
    issueEquipment: () => F("Issue equipment", "Record an equipment loan.", [
      { name: "item", label: "Equipment", placeholder: "e.g. Epson EB-X49 · CSE-L3-006", required: true },
      { name: "to", label: "Issued to", placeholder: "Faculty name", required: true },
      { name: "due", label: "Due date", type: "date" },
    ], "Issue equipment", issueLoan),
    newAllocation: () => F("New allocation", "Allocate students to an exam lab.", [
      { name: "exam", label: "Examination", placeholder: "e.g. DBMS Lab Examination", required: true },
      { name: "date", label: "Date", type: "date" },
      { name: "session", label: "Session", type: "select", options: ["09:00 AM", "01:30 PM"] },
      { name: "lab", label: "Lab", type: "select", options: LABS },
      { name: "students", label: "Students", type: "number", placeholder: "Number of students", required: true },
    ], "Create allocation", addAllocation),
  };
}

/* ---------- Dashboard ---------- */
export function LabDashboard() {
  const { d, openModal } = useLab();
  const f = useForms();
  const nav = useNavigate();
  const mon = d.days[0];
  const avail = d.assets.filter((a) => a.status === "Available").length;
  const loaned = d.assets.filter((a) => a.status === "Issued").length;
  const repair = d.assets.filter((a) => a.status === "Needs repair").length;
  const pct = Math.round((avail / d.assets.length) * 100);
  const urgent = d.tickets.filter((t) => t.priority === "High" && t.status !== "Resolved");
  const pendingReq = d.requests.filter((r) => r.status === "New request").length;
  const updates = d.software.filter((s) => s.status === "Update reminder").length;
  const sem = [["I sem", 4], ["III sem", 6], ["V sem", 12]];

  return (
    <Page title="Welcome back, Lab Technician" sub="Manage your labs, bookings, equipment and daily activities from one place.">
      <section className="lb-banner">
        <span className="lb-ico big"><CalendarCheck size={16} /></span>
        <div><small>LAB OPERATIONS · THIS WEEK</small><strong>Practical sessions are underway — review the weekly lab timetable.</strong></div>
        <button className="btn btn-primary" onClick={() => nav("/lab/schedule")}>View <ArrowRight size={12} /></button>
      </section>

      <div className="lb-grid">
        <section className="lb-card">
          <div className="lb-card-head">
            <div><h2>Weekly Lab Schedule</h2><p className="muted sm">Weekly highlights · {mon.sessions.length + mon.also.length} sessions today · All times in IST</p></div>
            <button className="lb-chip" onClick={() => nav("/lab/schedule")}><Calendar size={13} />30 Nov – 05 Dec 2026<ChevronDown size={12} /></button>
          </div>
          <Table head={["DAY", "TIME SLOT", "LAB", "SUBJECT", "FACULTY"]}>
            {d.days.map((day, i) => {
              const s = day.sessions[0];
              return (
                <tr key={day.key} className={i === 0 ? "hl" : ""} onClick={() => openModal("session", { session: s, day: day.long })} tabIndex={0} style={{ cursor: "pointer" }}>
                  <td><b>{day.label}</b></td><td>{s.time}</td><td>{s.place.split(" · ")[0]}</td><td>{s.title}</td><td>{s.faculty}</td>
                </tr>
              );
            })}
          </Table>
          <div className="lb-urgent">
            <div><b>{urgent.length} urgent</b><small>{urgent[0] ? `${urgent[0].asset || urgent[0].id} · ${urgent[0].issue.split(" · ")[0]} · Reported 2 hours ago` : "No urgent tickets"}</small></div>
            <button className="btn" onClick={() => nav("/lab/maintenance")}>Review maintenance <ArrowRight size={12} /></button>
          </div>
          <div className="lb-quick">
            <span>Quick actions</span>
            <button className="btn btn-primary" onClick={f.addEquipment}><Plus size={12} />Add equipment</button>
            <button className="btn" onClick={f.reportIssue}>Report an issue</button>
            <button className="btn" onClick={() => nav("/lab/schedule")}>Full timetable <ArrowRight size={12} /></button>
          </div>
        </section>

        <section className="lb-card">
          <div className="lb-card-head"><div><h2>Analytics</h2><p className="muted sm">Your CSE labs at a glance</p></div><small className="faint">THIS WEEK</small></div>
          <div className="lb-tiles">
            {[[pad(4), "Total Labs", "Assigned CSE labs"], [pad(mon.sessions.length + mon.also.length), "Today's Bookings", "Scheduled sessions"], [pad(pendingReq), "Pending Requests", "Awaiting review"], [pad(updates), "Software Updates", "Updates due"]].map(([n, t, s]) => (
              <div className="lb-tile" key={t}><small>{t}</small><strong>{n}</strong><small>{s}</small></div>
            ))}
          </div>
          <h3>Weekly lab sessions by semester</h3>
          <p className="muted sm">Scheduled practicals · 30 Nov – 05 Dec</p>
          <div className="lb-bars" role="img" aria-label="Weekly lab sessions by semester">
            {sem.map(([l, v]) => (
              <div key={l} className="lb-bar"><b>{v}</b><i className={v === 12 ? "hot" : ""} style={{ height: `${(v / 12) * 100}%` }} /><span>{l}</span></div>
            ))}
          </div>
          <div className="lb-avail"><span>Equipment availability</span><b>{pct}%</b></div>
          <div className="lb-progress"><i style={{ width: `${pct}%` }} /></div>
          <small className="faint">{avail} of {d.assets.length} assets available · {loaned} on loan · {repair} in maintenance</small>
        </section>
      </div>
    </Page>
  );
}

/* ---------- Exam allocation ---------- */
export function ExamAllocation() {
  const { d } = useLab();
  const f = useForms();
  const students = 180 + d.allocations.slice(4).reduce((n, a) => n + a.students, 0);
  return (
    <Page title="Exam Student Allocation" sub="Review lab seating and student allocation for examinations."
      action={<button className="btn btn-primary btn-lg" onClick={f.newAllocation}><Plus size={14} />New Allocation</button>}>
      <Stats items={[[students, "Students allocated"], [pad(4), "Exam labs"], [pad(d.allocations.length + 2), "Upcoming exams"], ["30", "Nov 2026"]]} />
      <section className="lb-card">
        <h2>Upcoming exam allocations</h2><p className="muted sm">Department: Computer Science and Engineering</p>
        <Table head={["EXAMINATION", "DATE & SESSION", "LAB", "STUDENTS", "SEAT RANGE", "STATUS"]}>
          {d.allocations.map((a) => (
            <tr key={a.id}><td>{a.exam}</td><td>{a.when}</td><td>{a.lab}</td><td>{a.students}</td><td>{a.seats}</td><td><Tag s={a.status} /></td></tr>
          ))}
        </Table>
        <p className="muted sm">Allocation updates will also appear in your notifications.</p>
      </section>
    </Page>
  );
}

/* ---------- Software ---------- */
export function Software() {
  const { d, openModal } = useLab();
  const [all, setAll] = useState(false);
  const rows = all ? d.software : d.software.slice(0, 5);
  const due = d.software.filter((s) => s.status === "Update reminder").length;
  return (
    <Page title="Software List & Updates" sub="Track installed software and keep your lab systems up to date.">
      <Stats items={[[d.software.length, "Software titles"], [pad(due), "Updates due"], [pad(4), "Labs covered"], [d.assets.filter((a) => a.status === "Available").length, "Available systems"]]} />
      <section className="lb-card">
        <h2>Installed software &amp; update reminders</h2><p className="muted sm">Review required versions before the next lab session.</p>
        <Table head={["SOFTWARE", "INSTALLED VERSION", "TARGET LABS", "LAST CHECKED", "UPDATE STATUS"]}>
          {rows.map((s) => (
            <tr key={s.id} onClick={() => openModal("software", { id: s.id })} style={{ cursor: "pointer" }}>
              <td>{s.name}</td><td>{s.ver}</td><td>{s.labs}</td><td>{s.checked}</td><td><Tag s={s.status} /></td>
            </tr>
          ))}
        </Table>
        <div className="lb-foot-row">
          <p className="muted sm">Updates are carried out according to the department’s approved maintenance process.</p>
          <button className="link" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${d.software.length} titles`}</button>
        </div>
      </section>
    </Page>
  );
}

/* ---------- Schedule ---------- */
export function Schedule() {
  const { d, openModal, checks, setChecks } = useLab();
  const nav = useNavigate();
  const [key, setKey] = useState("mon");
  const day = d.days.find((x) => x.key === key);
  const hlIdx = day.sessions.findIndex((s) => s.status === "Upcoming");
  const next = d.days[0].sessions[1];
  return (
    <Page title="Lab schedule" sub="Plan setups and see what is happening today." action={<span className="lb-chip static">November 2026</span>}>
      <section className="lb-week">
        <div><small>THIS WEEK</small><b>30 Nov – 05 Dec</b></div>
        <div className="lb-days">
          {d.days.map((x) => (<button key={x.key} className={`lb-day ${key === x.key ? "on" : ""}`} onClick={() => setKey(x.key)}>{x.label}</button>))}
        </div>
      </section>
      <div className="lb-grid wide">
        <section className="lb-card">
          <div className="lb-card-head"><h2>{day.long}</h2><span className="lb-chip static sm">{day.sessions.length + (day.also?.length || 0)} sessions</span></div>
          <ul className="lb-sessions">
            {day.sessions.map((s, i) => (
              <li key={i} className={i === hlIdx ? "hl" : ""}>
                <button onClick={() => openModal("session", { session: s, day: day.long })}>
                  <span className="t">{s.time}</span>
                  <span className="m"><strong>{s.title}</strong><small>{s.place} · {s.faculty}</small></span>
                  <span className={`tag ${i === hlIdx ? "hot" : ""}`}>{s.status}</span>
                </button>
              </li>
            ))}
          </ul>
          {day.also && <p className="muted sm">Also today: {day.also.join(" / ")}</p>}
        </section>
        <div className="lb-side">
          <section className="lb-card">
            <h2>Next session checklist</h2><p className="muted sm">DBMS · CSE Lab 2 · 10:30 AM</p>
            <ul className="lb-checks">
              {d.checklist.map((c, i) => (
                <li key={c}><label><input type="checkbox" checked={checks[i]} onChange={() => setChecks(checks.map((v, j) => (j === i ? !v : v)))} /><span className="box">{checks[i] && <Check size={11} />}</span>{c}</label></li>
              ))}
            </ul>
            <button className="btn btn-primary lb-wide" onClick={() => openModal("session", { session: next, day: d.days[0].long })}>View session details <ArrowRight size={12} /></button>
          </section>
          <section className="lb-card soft">
            <h2>Your assigned labs</h2>
            <p className="muted">CSE Lab 1 · CSE Lab 2<br />CSE Lab 3 · CSE Lab 4</p>
            <small className="faint">Department timetable · Updated today</small>
            <button className="link" onClick={() => nav("/lab/booking")}>Manage bookings</button>
          </section>
        </div>
      </div>
    </Page>
  );
}

/* ---------- Booking ---------- */
export function Booking() {
  const { d, decide } = useLab();
  const nav = useNavigate();
  const fresh = d.requests.filter((r) => r.status === "New request").length;
  const confirmed = 12 + d.requests.filter((r) => r.status === "Confirmed").length;
  return (
    <Page title="Lab Slot Booking" sub="Review requests and manage your department’s lab availability."
      action={<button className="btn" onClick={() => nav("/lab/schedule")}>View lab timetable <ArrowRight size={12} /></button>}>
      <Stats items={[[pad(fresh), "New requests"], [confirmed, "Confirmed bookings"], [pad(6), "Available slots"], [pad(4), "Assigned labs"]]} />
      <div className="lb-grid wide">
        <section className="lb-card">
          <h2>New booking requests</h2><p className="muted sm">Review upcoming requests from your department.</p>
          <ul className="lb-reqs">
            {d.requests.map((r) => (
              <li key={r.id}>
                <div><strong>{r.title}</strong><small>{r.who}</small><small>{r.when}</small></div>
                {r.status === "New request" ? (
                  <div className="lb-act"><button className="btn btn-primary" onClick={() => decide(r.id, "Confirmed")}>Approve</button><button className="btn" onClick={() => decide(r.id, "Declined")}>Decline</button></div>
                ) : <Tag s={r.status} />}
              </li>
            ))}
          </ul>
        </section>
        <section className="lb-card soft">
          <h2>Lab availability</h2><p className="muted sm">Your assigned CSE labs</p>
          <ul className="lb-avl">{d.availability.map(([l, s]) => (<li key={l}><span>{l}</span><small>{s}</small></li>))}</ul>
          <button className="btn btn-primary lb-wide" onClick={() => nav("/lab/schedule")}>Open timetable</button>
        </section>
      </div>
    </Page>
  );
}

/* ---------- Inventory ---------- */
export function Inventory() {
  const { d, openModal } = useLab();
  const f = useForms();
  const [flt, setFlt] = useState({ q: "", lab: "All labs", status: "All statuses", cat: "All categories" });
  const [page, setPage] = useState(1);
  const count = (s) => d.assets.filter((a) => a.status === s).length;
  const list = d.assets.filter((a) =>
    `${a.id} ${a.name} ${a.cat}`.toLowerCase().includes(flt.q.trim().toLowerCase()) &&
    (flt.lab === "All labs" || a.lab === flt.lab) && (flt.status === "All statuses" || a.status === flt.status) &&
    (flt.cat === "All categories" || a.cat === flt.cat));
  const pages = Math.max(1, Math.ceil(list.length / 5));
  const cur = Math.min(page, pages);
  const rows = list.slice((cur - 1) * 5, cur * 5);
  const set = (p) => { setFlt({ ...flt, ...p }); setPage(1); };
  const cats = ["All categories", ...new Set(d.assets.map((a) => a.cat))];

  return (
    <Page title="Equipment inventory" sub="Track every asset across your department."
      action={<button className="btn btn-primary btn-lg" onClick={f.addEquipment}><Plus size={14} />Add equipment</button>}>
      <Stats items={[[d.assets.length, "Total assets"], [count("Available"), "Available"], [pad(count("Issued")), "Issued"], [pad(count("Needs repair")), "Under maintenance"]]} />
      <section className="lb-card">
        <div className="lb-card-head tight"><h2>All equipment</h2><span className="lb-chip static sm">{d.assets.length} assets</span></div>
        <div className="lb-tools">
          <label className="lb-find"><Search size={13} /><input placeholder="Search assets" value={flt.q} onChange={(e) => set({ q: e.target.value })} aria-label="Search assets" /></label>
          <span className="select lb-sel"><select value={flt.lab} onChange={(e) => set({ lab: e.target.value })} aria-label="Lab"><option>All labs</option>{LABS.map((l) => <option key={l}>{l}</option>)}</select><ChevronDown size={13} /></span>
          <button className="btn" onClick={() => openModal("form", {
            title: "Filters", sub: "Narrow the equipment list.",
            fields: [
              { name: "status", label: "Status", type: "select", options: ["All statuses", "Available", "Issued", "Needs repair"], value: flt.status },
              { name: "cat", label: "Category", type: "select", options: cats, value: flt.cat },
            ], submit: "Apply filters", onSubmit: (v) => set(v),
          })}>Filters</button>
          <button className="btn" onClick={() => downloadCSV("equipment-inventory.csv", [["Asset ID", "Equipment", "Location", "Category", "Status"], ...list.map((a) => [a.id, a.name, a.lab, a.cat, a.status])])}>Export <ArrowDown size={12} /></button>
        </div>
        <Table head={["ASSET ID", "EQUIPMENT", "LOCATION", "CATEGORY", "STATUS", "ACTION"]}>
          {rows.map((a) => (
            <tr key={a.id}><td>{a.id}</td><td>{a.name}</td><td>{a.lab}</td><td>{a.cat}</td><td><Tag s={a.status} /></td>
              <td><button className="link dark" onClick={() => openModal("asset", { asset: a })}>View <ArrowRight size={11} /></button></td></tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={6} className="muted">No assets match your filters.</td></tr>}
        </Table>
        <div className="lb-foot-row">
          <span className="muted sm">Showing {list.length ? (cur - 1) * 5 + 1 : 0}–{Math.min(cur * 5, list.length)} of {list.length} assets</span>
          <span className="lb-pager">
            <button className="btn" disabled={cur <= 1} onClick={() => setPage(cur - 1)}>Previous</button>
            <span className="muted sm">Page {cur} of {pages}</span>
            <button className="btn" disabled={cur >= pages} onClick={() => setPage(cur + 1)}>Next</button>
          </span>
        </div>
      </section>
    </Page>
  );
}

/* ---------- Maintenance ---------- */
export function Maintenance() {
  const { d, openModal } = useLab();
  const f = useForms();
  const [tab, setTab] = useState("all");
  const [all, setAll] = useState(false);
  const active = d.tickets.filter((t) => t.status !== "Resolved");
  const list = tab === "resolved" ? d.tickets.filter((t) => t.status === "Resolved") : tab === "high" ? active.filter((t) => t.priority === "High") : active;
  const rows = all ? list : list.slice(0, 5);
  const resolved = 22 + d.tickets.filter((t) => t.status === "Resolved").length;
  return (
    <Page title="Maintenance" sub="Keep your labs ready for every session."
      action={<button className="btn btn-primary btn-lg" onClick={f.reportIssue}><Plus size={14} />Report an issue</button>}>
      <Stats items={[[pad(active.length), "Open tickets"], [pad(active.filter((t) => t.priority === "High").length), "High priority"], [pad(active.filter((t) => t.status === "In progress").length), "In progress"], [resolved, "Resolved this month"]]} />
      <section className="lb-card">
        <h2>Active maintenance</h2>
        <div className="lb-row-between">
          <Tabs value={tab} onChange={(t) => { setTab(t); setAll(false); }} items={[["all", "All tickets"], ["high", "High priority"], ["resolved", "Resolved"]]} />
          <small className="faint">{active.length} open requests</small>
        </div>
        <Table head={["TICKET ID", "ISSUE / EQUIPMENT", "LOCATION", "PRIORITY", "STATUS", "ACTION"]}>
          {rows.map((t) => (
            <tr key={t.id}><td>{t.id}</td><td>{t.issue}</td><td>{t.lab}</td><td><Tag s={t.priority} /></td><td><Tag s={t.status} /></td>
              <td><button className="link dark" onClick={() => openModal("ticket", { id: t.id })}>View <ArrowRight size={11} /></button></td></tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={6} className="muted">No tickets in this view.</td></tr>}
        </Table>
        <div className="lb-foot-row">
          <span className="muted sm">Showing {rows.length} of {list.length} {tab === "resolved" ? "resolved" : "active"} tickets</span>
          {list.length > 5 && <button className="link" onClick={() => setAll(!all)}>{all ? "Show fewer" : "Show all"}</button>}
        </div>
      </section>
    </Page>
  );
}

/* ---------- Issue & return ---------- */
export function IssueReturn() {
  const { d, returnLoan } = useLab();
  const f = useForms();
  const [tab, setTab] = useState("active");
  const [all, setAll] = useState(false);
  const act = d.loans.filter((l) => l.status !== "Returned");
  const ret = d.loans.filter((l) => l.status === "Returned");
  const list = tab === "active" ? act : ret;
  const rows = all ? list : list.slice(0, 5);
  return (
    <Page title="Issue & return" sub="Manage equipment loans and timely returns."
      action={<button className="btn btn-primary btn-lg" onClick={f.issueEquipment}><Plus size={14} />Issue equipment</button>}>
      <Stats items={[[pad(act.length), "Active loans"], [pad(act.filter((l) => l.status === "Due today").length), "Due today"], [pad(act.filter((l) => l.status === "Overdue").length), "Overdue"], [33 + ret.length, "Returned this month"]]} />
      <section className="lb-card">
        <h2>Equipment loan register</h2>
        <div className="lb-row-between">
          <Tabs value={tab} onChange={(t) => { setTab(t); setAll(false); }} items={[["active", "Active loans"], ["returned", "Returned"]]} />
          <button className="btn" onClick={() => downloadCSV("issue-return-register.csv", [["Record", "Equipment", "Issued to", "Issued on", "Due date", "Status"], ...d.loans.map((l) => [l.id, l.item, l.to, l.on, l.due, l.status])])}>Export register <ArrowDown size={12} /></button>
        </div>
        <Table head={["RECORD", "EQUIPMENT", "ISSUED TO", "ISSUED ON", "DUE DATE", "STATUS", "ACTION"]}>
          {rows.map((l) => (
            <tr key={l.id}><td>{l.id}</td><td>{l.item}</td><td>{l.to}</td><td>{l.on}</td><td>{l.due}</td><td><Tag s={l.status} /></td>
              <td>{l.status !== "Returned" ? <button className="link dark" onClick={() => returnLoan(l.id)}>Return <ArrowRight size={11} /></button> : "—"}</td></tr>
          ))}
        </Table>
        <div className="lb-foot-row">
          <span className="muted sm">Showing {rows.length} of {list.length} {tab} loans</span>
          {list.length > 5 && <button className="link" onClick={() => setAll(!all)}>{all ? "Show fewer" : "Show all"}</button>}
        </div>
      </section>
    </Page>
  );
}

/* ---------- Reports ---------- */
export function Reports() {
  const { d, toast } = useLab();
  const { months, opened, resolved } = d.chart;
  const avail = d.assets.filter((a) => a.status === "Available").length;
  const byLab = LABS.map((l) => [l, d.assets.filter((a) => a.lab === l).length]);
  const max = Math.max(...byLab.map((x) => x[1]));
  const fixed = 22 + d.tickets.filter((t) => t.status === "Resolved").length;
  const dl = (name, rows) => { downloadCSV(name, rows); toast("Report downloaded."); };
  const invRows = () => [["Asset ID", "Equipment", "Location", "Category", "Status"], ...d.assets.map((a) => [a.id, a.name, a.lab, a.cat, a.status])];
  const mtRows = () => [["Ticket", "Issue", "Location", "Priority", "Status"], ...d.tickets.map((t) => [t.id, t.issue, t.lab, t.priority, t.status])];
  const loanRows = () => [["Record", "Equipment", "Issued to", "Issued on", "Due", "Status"], ...d.loans.map((l) => [l.id, l.item, l.to, l.on, l.due, l.status])];
  const lib = [["Inventory register", `${d.assets.length} assets · All labs`, "inventory-register.csv", invRows], ["Maintenance summary", "November 2026 · 28 requests", "maintenance-summary.csv", mtRows], ["Issue & return register", "November 2026 · 45 records", "issue-return-register.csv", loanRows]];
  return (
    <Page title="Reports & insights" sub="A clear picture of your labs and equipment."
      action={<button className="btn btn-primary btn-lg" onClick={() => dl("lab-report-summary.csv", [["Metric", "Value"], ["Equipment availability", `${Math.round((avail / d.assets.length) * 100)}%`], ["Issues resolved", fixed], ["Average resolution", "1.8 days"], ["On-time returns", "96%"]])}>Export report <ArrowDown size={13} /></button>}>
      <div className="lb-stats">
        {[[`${Math.round((avail / d.assets.length) * 100)}%`, "Equipment availability"], [fixed, "Issues resolved"], ["1.8 days", "Average resolution"], ["96%", "On-time returns"]].map(([n, l]) => (
          <div className="lb-stat col" key={l}><span>{l}</span><strong>{n}</strong></div>
        ))}
      </div>
      <div className="lb-grid reports">
        <section className="lb-card">
          <div className="lb-card-head"><div><h2>Maintenance overview</h2><p className="muted sm">Requests opened and resolved · Jun–Nov 2026</p></div><span className="lb-chip static sm">November 2026</span></div>
          <div className="lb-legend"><span><i />Opened</span><span><i className="r" />Resolved</span></div>
          <div className="lb-chart" role="img" aria-label="Requests opened and resolved per month">
            {months.map((m, i) => (
              <div key={m} className="grp">
                <div className="pair"><i style={{ height: `${(opened[i] / 30) * 100}%` }} title={`Opened ${opened[i]}`} /><i className="r" style={{ height: `${(resolved[i] / 30) * 100}%` }} title={`Resolved ${resolved[i]}`} /></div>
                <span>{m}</span>
              </div>
            ))}
          </div>
        </section>
        <section className="lb-card">
          <h2>Inventory by lab</h2>
          <ul className="lb-invlab">
            {byLab.map(([l, n], i) => (<li key={l}><span>{l}</span><div><i className={i === 0 ? "hot" : ""} style={{ width: `${(n / max) * 100}%` }} /></div><b>{n}</b></li>))}
          </ul>
        </section>
      </div>
      <section className="lb-card">
        <h2>Report library</h2>
        <div className="lb-lib">
          {lib.map(([t, s, file, rows]) => (
            <button key={t} onClick={() => dl(file, rows())}><span><strong>{t}</strong><small>{s}</small></span><ArrowDown size={14} /></button>
          ))}
        </div>
      </section>
    </Page>
  );
}

/* ---------- Settings & profile ---------- */
export function LabSettings() {
  const { d, setPrefs, toast, openModal } = useLab();
  const nav = useNavigate();
  const keys = Object.keys(PREF_LABELS);
  const paused = keys.every((k) => !d.prefs[k]);
  const all = (v) => setPrefs(Object.fromEntries(keys.map((k) => [k, v])));
  return (
    <Page title="Settings" sub="Choose how your workspace works for you.">
      <div className="lb-grid wide">
        <section className="lb-card">
          <h2>Workspace notifications</h2><p className="muted sm">Stay informed about requests, allocations and lab maintenance.</p>
          <ul className="lb-prefs">
            {keys.map((k) => (
              <li key={k}><span>{PREF_LABELS[k]}</span>
                <button className={`tag toggle ${d.prefs[k] ? "" : "off"}`} role="switch" aria-checked={d.prefs[k]} onClick={() => setPrefs({ [k]: !d.prefs[k] })}>{d.prefs[k] ? "Enabled" : "Paused"}</button></li>
            ))}
          </ul>
          <div className="lb-row-between pt">
            <button className="btn" onClick={() => all(paused)}>{paused ? "Resume notifications" : "Pause notifications"}</button>
            <button className="btn btn-primary" onClick={() => toast(sampleOnly("Preferences saved."))}>Save preferences</button>
          </div>
          <p className="muted sm">You can re-enable these reminders at any time.</p>
        </section>
        <section className="lb-card soft">
          <h2>Account &amp; security</h2>
          <small className="faint cap">SIGNED IN AS</small>
          <h3 className="big">{d.profile.role}</h3>
          <p className="muted sm">{d.profile.empId}</p><p className="muted sm">{d.profile.dept}</p>
          <hr />
          <h3>Manage your profile</h3><p className="muted sm">Update your contact information from Edit Profile.</p>
          <button className="btn lb-wide" onClick={() => openModal("editProfile")}>Edit Profile <ArrowRight size={12} /></button>
          <button className="btn lb-wide" onClick={() => openModal("logout")}>Logout</button>
          <button className="link" onClick={() => nav("/lab/profile")}>View my profile</button>
        </section>
      </div>
    </Page>
  );
}

export function LabProfile() {
  const { d, openModal } = useLab();
  const { role } = useApp();
  const rows = [["Name", d.profile.name], ["Role", d.profile.role], ["Department", d.profile.dept], ["Employee ID", d.profile.empId], ["Official email", d.profile.email || "Not provided"], ["Contact", d.profile.contact || "Not provided"]];
  return (
    <Page title="My profile" sub="Your Lab Technician account details." action={<button className="btn btn-primary btn-lg" onClick={() => openModal("editProfile")}>Edit Profile</button>}>
      <section className="lb-card">
        <dl className="lb-dl wide">{rows.map(([k, v]) => (<div key={k}><dt>{k.toUpperCase()}</dt><dd>{v}</dd></div>))}</dl>
        <small className="faint">Portal access: {role === "lab" ? "Lab Technician" : role}</small>
      </section>
    </Page>
  );
}
