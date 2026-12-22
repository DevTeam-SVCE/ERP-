import { useEffect, useMemo, useRef, useState } from "react";
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { BarChart3, Bell, Briefcase, Calendar, CheckSquare, ChevronDown, ChevronRight, ClipboardList, FileText, LayoutGrid, MoreHorizontal, Search, X } from "lucide-react";
import { useApp } from "../store";
import { homeFor } from "../accounts";
import { FacProvider, useFac } from "./FacContext";
import { FacModals } from "./FacModals";
import shield from "../assets/svce-shield.png";
import "./fac.css";

export const initials = (n) => n.replace("Dr. ", "").split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();

const PAGES = [
  ["Dashboard", "/faculty"], ["Activity Log", "/faculty/activity"], ["Schedule", "/faculty/schedule"], ["Full Timetable", "/faculty/timetable"],
  ["Attendance", "/faculty/attendance"], ["IA Marks", "/faculty/ia-marks"], ["Assignments", "/faculty/assignments"], ["Create New Assignment", "/faculty/assignments/new"],
  ["Workspace", "/faculty/workspace"], ["Edit Profile", "/faculty/profile"], ["Change Password", "/faculty/password"],
];

function Header() {
  const { profile, announcements, annRead, setAnnRead, openModal, log } = useFac();
  const { logout } = useApp();
  const nav = useNavigate();
  const loc = useLocation();
  const [panel, setPanel] = useState(null);
  const [q, setQ] = useState("");
  const ref = useRef(null);

  useEffect(() => { setPanel(null); }, [loc.pathname]);
  useEffect(() => {
    const h = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); ref.current?.focus(); }
      if (e.key === "Escape") setPanel(null);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? PAGES.filter(([n]) => n.toLowerCase().includes(t)).slice(0, 6) : [];
  }, [q]);
  const go = (p) => { setPanel(null); setQ(""); nav(p); };

  return (
    <header className="fc-header">
      <button className="fc-brand" onClick={() => nav("/faculty")} aria-label="Go to dashboard">
        <img src={shield} alt="" />
        <span><strong>Sri Venkateshwara College of Engineering</strong><small>Computer Science &amp; Engineering</small></span>
      </button>
      <div className="fc-search">
        <Search size={13} />
        <input ref={ref} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your workspace" aria-label="Search your workspace" />
        <kbd>⌘ K</kbd>
        {q.trim() && (
          <div className="dropdown fc-results">
            {results.length === 0 ? <p className="muted sm pad">No matches for “{q}”.</p> : results.map(([n, p]) => (
              <button key={p} onClick={() => go(p)}><span>{n}</span><ChevronRight size={12} /></button>
            ))}
          </div>
        )}
      </div>
      <button className="fc-bell" aria-label="Announcements" onClick={() => setPanel(panel === "n" ? null : "n")}>
        <Bell size={15} />{!annRead && <i className="fc-dot" />}
      </button>
      <button className="fc-user" onClick={() => setPanel(panel === "p" ? null : "p")} aria-label="Profile menu">
        <span className="avatar lg">{initials(profile.name)}</span>
        <span><strong>{profile.name}</strong><small>{profile.designation}</small></span>
        <ChevronDown size={13} />
      </button>

      {panel && <div className="away" onClick={() => setPanel(null)} />}

      {panel === "n" && (
        <div className="dropdown fc-panel" role="dialog" aria-label="Announcements">
          <div className="fc-panel-head"><h2>Announcements</h2><button className="fc-x" aria-label="Close" onClick={() => setPanel(null)}><X size={13} /></button></div>
          <ul className="fc-notifs">
            {announcements.map((a) => (
              <li key={a.id}><button onClick={() => { setAnnRead(true); setPanel(null); openModal("announcement", { a }); }}><strong>{a.title}</strong><small>{a.line}</small></button></li>
            ))}
          </ul>
        </div>
      )}

      {panel === "p" && (
        <div className="dropdown fc-panel fc-profile" role="menu" aria-label="Profile menu">
          <div className="fc-me"><span className="avatar lg">{initials(profile.name)}</span><span><strong>{profile.name}</strong><small>{profile.designation}</small></span></div>
          <dl className="fc-dl">
            <dt>Faculty ID</dt><dd>{profile.facId}</dd>
            <dt>Department</dt><dd>{profile.dept}</dd>
            <dt>Email</dt><dd>{profile.email}</dd>
            <dt>Phone</dt><dd>{profile.phone}</dd>
          </dl>
          <button className="fc-menu-item" onClick={() => { log("Opened faculty profile", "Profile & Account", "Profile"); go("/faculty/profile"); }}>Edit Profile <ChevronRight size={13} /></button>
          <button className="fc-menu-item" onClick={() => go("/faculty/password")}>Change Password <ChevronRight size={13} /></button>
          <button className="fc-menu-item danger" onClick={() => { logout(); nav("/logged-out"); }}>Log out</button>
        </div>
      )}
    </header>
  );
}

const TABS = [
  ["/faculty", "Dashboard", LayoutGrid, true], ["/faculty/activity", "Activity Log", ClipboardList],
  ["/faculty/schedule", "Schedule", Calendar], ["/faculty/attendance", "Attendance", CheckSquare],
];
const MORE = [["/faculty/assignments", "Assignments", FileText], ["/faculty/workspace", "Workspace", Briefcase], ["/faculty/ia-marks", "IA Marks", BarChart3]];

function BottomNav() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const nav = useNavigate();
  useEffect(() => { setOpen(false); }, [pathname]);
  const active = MORE.some(([p]) => pathname.startsWith(p)) || ["/faculty/profile", "/faculty/password"].includes(pathname);
  return (
    <nav className="fc-nav" aria-label="Main">
      {TABS.map(([to, label, Icon, end]) => (
        <NavLink key={to} to={to} end={end} className={({ isActive }) => `fc-tab ${isActive || (to === "/faculty/schedule" && pathname === "/faculty/timetable") ? "active" : ""}`}>
          <span className="fc-ico"><Icon size={15} /></span><span>{label}</span>
        </NavLink>
      ))}
      <div className="fc-more-wrap">
        <button className={`fc-tab ${active || open ? "active" : ""}`} onClick={() => setOpen(!open)} aria-expanded={open}>
          <span className="fc-ico"><MoreHorizontal size={15} /></span><span>MORE</span>
        </button>
        {open && (
          <>
            <div className="away" onClick={() => setOpen(false)} />
            <div className="dropdown fc-more" role="menu">
              <div className="fc-more-head"><span>MORE</span><button className="fc-x" aria-label="Close" onClick={() => setOpen(false)}><X size={12} /></button></div>
              {MORE.map(([to, label, Icon]) => (<button key={to} className="fc-menu-item" onClick={() => nav(to)}><Icon size={14} />{label}</button>))}
            </div>
          </>
        )}
      </div>
    </nav>
  );
}

export default function FacShell() {
  const { role } = useApp();
  if (role !== "faculty") return <Navigate to={role ? homeFor(role) : "/login"} replace />;
  return (<FacProvider><Layout /></FacProvider>);
}

function Layout() {
  const { toastMsg } = useFac();
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return (
    <div className="fc-app">
      <Header />
      <main className="fc-main"><Outlet /></main>
      <BottomNav />
      <FacModals />
      {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
    </div>
  );
}

