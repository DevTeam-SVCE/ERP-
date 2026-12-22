import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight, Calendar, Check, ChevronRight, ClipboardList, Clock, ListChecks, Mail, MapPin,
  MoreHorizontal, Plus, Send, Sparkles, Users,
} from "lucide-react";
import { useApp, metaOf } from "./store";
import { ENROLLED_BASE } from "./data";
import { Aside, Badge, Card, PageHead, TIP } from "./components/ui";
import shield from "./assets/svce-shield.png";

/* ---------------- Dashboard ---------------- */
export function Dashboard() {
  const { data, profile, forms, openModal } = useApp();
  const nav = useNavigate();
  const now = new Date();
  const h = now.getHours();
  const greet = h < 12 ? "Morning" : h < 17 ? "Afternoon" : "Evening";
  const dateLabel = now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short", year: "numeric" }).replace(",", " ·").toUpperCase();
  const meeting = data.meetings.find((m) => m.status !== "Completed") || data.meetings[0];
  const newMsgs = data.teacher.filter((t) => t.status === "New").length;

  const stats = [
    [Users, "Total Students", ENROLLED_BASE + data.students.length, "Across CSE · 5th Semester"],
    [ListChecks, "Responses Received", 45, "75% response rate"],
    [Clock, "Pending Responses", 15, "Awaiting student action"],
    [Mail, "Teacher Updates", data.teacher.length, `${newMsgs} new message${newMsgs === 1 ? "" : "s"} today`],
  ];
  const actions = [
    [Plus, "Create Information Collection", forms.createCollection, true],
    [ClipboardList, "Collect Complaints / Feedback", forms.submitComplaint],
    [Send, "Send Report to Teacher", forms.sendReport],
    [Sparkles, "Share Announcement", forms.shareAnnouncement],
  ];

  const Mini = ({ title, sub, items, to }) => (
    <Card title={title} sub={sub} action={<button className="icon-btn" aria-label={`Open ${title}`} onClick={() => nav(to)}><MoreHorizontal size={16} /></button>}>
      <ul className="mini">
        {items.map((i) => (
          <li key={i.id}>
            <div><strong>{i.title}</strong><small>{i.sub}</small></div>
            <div className="mini-r"><small>{i.time}</small><Badge s={i.status} /></div>
          </li>
        ))}
      </ul>
    </Card>
  );

  return (
    <>
      <div className="greet">
        <div>
          <h1>Good {greet}, {profile.name.split(" ")[0]}! <span aria-hidden>👋</span></h1>
          <p className="muted">Here's what's happening in your class today.</p>
        </div>
        <span className="date-pill">{dateLabel}</span>
      </div>

      <div className="stats">
        {stats.map(([Icon, label, num, note]) => (
          <div className="card stat" key={label}>
            <p className="muted sm"><Icon size={13} /> {label}</p>
            <strong>{num}</strong>
            <p className="muted sm">{note}</p>
          </div>
        ))}
      </div>

      <div className="qa-head"><h2>Quick Actions</h2><small className="muted">Common tasks for your class</small></div>
      <div className="qa">
        {actions.map(([Icon, label, fn, primary]) => (
          <button key={label} className={`qa-btn ${primary ? "primary" : ""}`} onClick={fn}><Icon size={14} />{label}</button>
        ))}
      </div>

      <div className="triple">
        <Mini title="Recent Activity" sub="Latest updates from your class" items={data.activity} to="/notifications" />
        <Mini title="Teacher Messages" sub="Recent faculty communication" items={data.teacher.slice(0, 3)} to="/teacher" />
        <Mini title="Class Announcements" sub="Important updates for students" items={data.announcements.slice(0, 3)} to="/announcements" />
      </div>

      <section className="card upcoming">
        <div>
          <p className="chips"><span className="eyebrow">UPCOMING MEETING</span><Badge s={meeting.status} /></p>
          <h2>{meeting.title}</h2>
          <p className="muted sm">Organised by {meeting.organiser}</p>
          <p className="sm meta-line"><Calendar size={12} /> {meeting.date} {meeting.time.replace(" AM –", "–").replace(" – ", "–")} <MapPin size={12} /> {meeting.venue}</p>
          <p className="muted sm">Agenda: {meeting.agenda}</p>
        </div>
        <button className="btn btn-primary" onClick={() => openModal("meeting", { id: meeting.id })}>View Details <ArrowRight size={13} /></button>
      </section>
    </>
  );
}

/* ---------------- List pages ---------------- */
const PAGES = {
  students: { key: "students", title: "Student Directory", sub: "Browse and manage your CSE · 5th Semester class roster.", action: ["Add student", "addStudent"], glance: (d) => `${ENROLLED_BASE + d.students.length} enrolled students` },
  collect: { key: "collections", title: "Collect Information", sub: "Create forms, track submissions and review class responses.", action: ["Create collection", "createCollection"] },
  complaints: { key: "complaints", title: "Complaints & Feedback", sub: "Review class concerns and follow up on submitted feedback.", action: ["Submit a complaint", "submitComplaint"] },
  teacher: { key: "teacher", title: "Teacher Communication", sub: "Messages and updates from your faculty coordinators.", action: ["Compose message", "sendReport"] },
  announcements: { key: "announcements", title: "Class Announcements", sub: "Important notices and upcoming academic events.", action: ["Create announcement", "shareAnnouncement"] },
  meetings: { key: "meetings", title: "Meetings", sub: "Upcoming and previous meetings relevant to your class.", action: ["View calendar", "calendar"], glance: (d) => { const n = d.meetings.filter((m) => m.status === "Confirmed").length; return `${n} confirmed meeting${n === 1 ? "" : "s"}`; } },
  requests: { key: "requests", title: "Requests", sub: "Track requests submitted by students and class representatives.", action: ["New request", "newRequest"] },
  notifications: { key: "notifications", title: "Notifications", sub: "Updates from the Principal, HOD, teachers and classmates.", action: ["Mark all as read", "markAll"], glance: (d) => `${d.notifications.filter((n) => n.status === "New").length} unread updates` },
};

export function ListPage({ page }) {
  const cfg = PAGES[page];
  const { data, forms, openModal, patch, markAllRead } = useApp();
  const [filter, setFilter] = useState({ search: "", status: "All statuses", range: "All dates" });
  const items = data[cfg.key];
  const statuses = [...new Set(items.map((i) => i.status))];
  const maxAge = { "Last 7 days": 7, "Last 30 days": 30 }[filter.range] ?? Infinity;
  const shown = items.filter(
    (i) =>
      `${i.title} ${metaOf(i)}`.toLowerCase().includes(filter.search.trim().toLowerCase()) &&
      (filter.status === "All statuses" || i.status === filter.status) &&
      (i.age ?? 0) <= maxAge
  );
  const filtered = filter.search || filter.status !== "All statuses" || filter.range !== "All dates";

  const runAction = () => {
    const name = cfg.action[1];
    if (name === "calendar") openModal("calendar");
    else if (name === "markAll") markAllRead();
    else forms[name]();
  };
  const open = (i) => {
    if (page === "meetings") return openModal("meeting", { id: i.id });
    if (page === "notifications" && i.status === "New") patch("notifications", i.id, { status: "Read" });
    openModal("detail", { item: i, section: cfg.title });
  };

  return (
    <>
      <PageHead title={cfg.title} sub={cfg.sub}>
        <button className="btn btn-primary" onClick={runAction}><Plus size={13} />{cfg.action[0]}</button>
        <button className="btn" onClick={() => forms.filters({ statuses, current: filter, apply: setFilter })}>Filters and search</button>
        {filtered && <button className="btn btn-ghost" onClick={() => setFilter({ search: "", status: "All statuses", range: "All dates" })}>Clear filters</button>}
      </PageHead>
      <div className="two-col">
        <Card title={cfg.title} sub="Overview · Search and filters available">
          <ul className="rows">
            {shown.map((i) => (
              <li key={i.id}>
                <button className="row" onClick={() => open(i)}>
                  <span><strong>{i.title}</strong><small>{metaOf(i)}</small></span>
                  <Badge s={i.status} />
                </button>
              </li>
            ))}
            {shown.length === 0 && <li className="muted pad">No records match your filters.</li>}
          </ul>
        </Card>
        <Aside glance={cfg.glance ? cfg.glance(data) : "Latest module activity"} tip={TIP} />
      </div>
    </>
  );
}

/* ---------------- Account pages ---------------- */
export function Profile() {
  const { profile, forms } = useApp();
  const nav = useNavigate();
  const rows = [["Name", profile.name], ["Role", `CR · ${profile.cls}`], ["College", profile.college], ["Email", profile.email]];
  return (
    <>
      <PageHead title="My Profile" sub="Manage your CR profile and account preferences.">
        <button className="btn btn-primary" onClick={forms.editProfile}><Plus size={13} />Edit profile</button>
        <button className="btn" onClick={() => nav("/settings")}>Account preferences</button>
      </PageHead>
      <div className="two-col">
        <Card title="My Profile" sub="Your class representative account">
          <ul className="rows">
            {rows.map(([k, v]) => (
              <li key={k}><button className="row" onClick={forms.editProfile}><span><strong>{k}</strong><small>{v}</small></span><ChevronRight size={14} /></button></li>
            ))}
          </ul>
        </Card>
        <Aside glance="Latest module activity" tip="Keep your contact details up to date so faculty and classmates can reach you." />
      </div>
    </>
  );
}

export function AccountSettings() {
  const { profile, openModal } = useApp();
  const rows = [["Display name", profile.name], ["College email", profile.email], ["Class", profile.cls], ["Role", profile.role]];
  return (
    <>
      <PageHead title="Account Settings" sub="Review your account details and class representative preferences.">
        <button className="btn btn-primary" onClick={() => openModal("saved")}><Check size={13} />Save changes</button>
      </PageHead>
      <div className="two-col">
        <Card title="Account Settings" sub="Your portal account">
          <ul className="rows">{rows.map(([k, v]) => <li key={k} className="row static"><span><strong>{k}</strong><small>{v}</small></span></li>)}</ul>
        </Card>
        <Aside glance="CR · CSE · 5th Semester" tip="Your college and class details identify your account across the portal." />
      </div>
    </>
  );
}

const PREFS = [
  ["faculty", "Faculty communication", "Messages and timetable updates · In-app"],
  ["collections", "Information collections", "New collections and response updates · In-app"],
  ["meetings", "Meetings", "Invitations and reminders · In-app"],
  ["announcements", "Class announcements", "Academic notices and events · In-app"],
];

export function NotificationPrefs() {
  const { prefs, setPrefs, openModal } = useApp();
  return (
    <>
      <PageHead title="Notification Preferences" sub="Choose which class updates you want to follow.">
        <button className="btn btn-primary" onClick={() => openModal("saved")}><Check size={13} />Save preferences</button>
      </PageHead>
      <div className="two-col">
        <Card title="Notification Preferences" sub="Your portal account">
          <ul className="rows">
            {PREFS.map(([k, t, s]) => (
              <li key={k} className="row static">
                <span><strong>{t}</strong><small>{s}</small></span>
                <button
                  className={`toggle ${prefs[k] ? "on" : ""}`}
                  role="switch"
                  aria-checked={prefs[k]}
                  aria-label={t}
                  onClick={() => setPrefs((p) => ({ ...p, [k]: !p[k] }))}
                >
                  {prefs[k] ? "On" : "Off"}
                </button>
              </li>
            ))}
          </ul>
        </Card>
        <Aside glance="CR · CSE · 5th Semester" tip="All notifications remain available in the Notifications page." />
      </div>
    </>
  );
}

export function Help() {
  const nav = useNavigate();
  const rows = [
    ["Manage your class", "Open Students to find class roster details."],
    ["Collect information", "Create a collection and track responses from your class."],
    ["Raise a concern", "Use Complaints & Feedback to follow up on class issues."],
    ["Stay connected", "Read faculty updates, announcements and meeting details."],
  ];
  return (
    <>
      <PageHead title="Help and Support" sub="Find your way around the application.">
        <button className="btn btn-primary" onClick={() => nav("/")}><Check size={13} />Back to dashboard</button>
      </PageHead>
      <div className="two-col">
        <Card title="Help and Support" sub="A quick guide for class representatives">
          <ul className="rows">{rows.map(([t, s]) => <li key={t} className="row static"><span><strong>{t}</strong><small>{s}</small></span></li>)}</ul>
        </Card>
        <Aside glance="CR · CSE · 5th Semester" tip="Use the bottom navigation to switch modules. The More menu provides quick access to additional pages." />
      </div>
    </>
  );
}

export function LoggedOut() {
  const nav = useNavigate();
  return (
    <div className="app">
      <header className="header">
        <span className="header-brand static">
          <img src={shield} alt="" />
          <span><strong>Sri Venkateshwara College of Engineering</strong><small>SVCE</small></span>
        </span>
      </header>
      <main className="main center-screen">
        <section className="card logged-out">
          <h1>You're logged out</h1>
          <p className="muted">Your portal session has ended. Return to the portal to continue exploring the prototype.</p>
          <button className="btn btn-primary" onClick={() => nav("/login")}>Return to portal</button>
        </section>
      </main>
    </div>
  );
}
