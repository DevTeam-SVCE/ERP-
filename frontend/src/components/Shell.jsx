import { useEffect, useMemo, useRef, useState } from "react";
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRight, Bell, ChevronDown, ClipboardList, HelpCircle, LayoutGrid, LogOut, MessageCircle,
  Mail, MoreHorizontal, Moon, Search, Settings, Sun, User, Users, X,
} from "lucide-react";
import { useApp } from "../store";
import { homeFor } from "../accounts";
import { useTheme } from "../theme";
import { Brand, initials } from "./ui";
import ModalHost from "./modals";
import shield from "../assets/svce-shield.png";

const SOURCES = [
  ["students", "/students", "Student"], ["requests", "/requests", "Request"],
  ["announcements", "/announcements", "Announcement"], ["complaints", "/complaints", "Complaint"],
  ["collections", "/collect", "Collection"], ["meetings", "/meetings", "Meeting"],
  ["teacher", "/teacher", "Message"],
];

function Header() {
  const { data, unread, profile, openModal, markAllRead } = useApp();
  const nav = useNavigate();
  const [panel, setPanel] = useState(null);
  const [q, setQ] = useState("");
  const ref = useRef(null);
  const [theme, toggleTheme] = useTheme();
  const loc = useLocation();

  useEffect(() => { setPanel(null); }, [loc.pathname]);
  useEffect(() => {
    const h = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        ref.current?.focus();
      }
      if (e.key === "Escape") setPanel(null);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return [];
    return SOURCES.flatMap(([key, path, kind]) =>
      data[key]
        .filter((i) => `${i.title} ${i.meta ?? ""} ${i.sub ?? ""}`.toLowerCase().includes(t))
        .map((i) => ({ id: `${key}-${i.id}`, title: i.title, kind, path }))
    ).slice(0, 6);
  }, [q, data]);

  const go = (path) => { setPanel(null); setQ(""); nav(path); };
  const menu = [
    ["Dashboard", LayoutGrid, "/"], ["My Profile", User, "/profile"], ["Account Settings", Settings, "/settings"],
    ["Notification Preferences", Bell, "/preferences"], ["Help and Support", HelpCircle, "/help"],
  ];

  return (
    <header className="header">
      <button className="header-brand" onClick={() => nav("/")} aria-label="Go to dashboard">
        <img src={shield} alt="" />
        <span><strong>Sri Venkateshwara College of Engineering</strong><small>SVCE</small></span>
      </button>

      <div className="search">
        <Search size={13} />
        <input
          ref={ref}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search students, requests, announcements…"
          aria-label="Search"
        />
        <kbd>Ctrl K</kbd>
        {q.trim() && (
          <div className="dropdown search-results">
            {results.length === 0 ? (
              <p className="muted sm pad">No matches for “{q}”.</p>
            ) : (
              results.map((r) => (
                <button key={r.id} onClick={() => go(r.path)}>
                  <span>{r.title}</span><small>{r.kind}</small>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      <button className="bell" aria-label="Notifications" onClick={() => setPanel(panel === "n" ? null : "n")}>
        <Bell size={14} />
        {unread > 0 && <span className="count">{unread}</span>}
      </button>

      <button className="profile-chip" onClick={() => setPanel(panel === "p" ? null : "p")} aria-label="Profile menu">
        <span className="avatar">{initials(profile.name)}</span>
        <span className="who"><strong>{profile.name}</strong><small>CR · CSE · 5th Sem</small></span>
        <ChevronDown size={12} />
      </button>

      {panel && <div className="away" onClick={() => setPanel(null)} />}

      {panel === "n" && (
        <div className="dropdown panel" role="dialog" aria-label="Notifications">
          <div className="modal-top"><Brand /><button className="icon-btn" aria-label="Close" onClick={() => setPanel(null)}><X size={14} /></button></div>
          <div className="panel-title">
            <div><h2>Notifications</h2><p className="muted sm">{unread} unread updates</p></div>
            <button className="link" onClick={markAllRead}>Mark all read</button>
          </div>
          <ul className="notif-list">
            {data.notifications.map((n) => (
              <li key={n.id}>
                <button onClick={() => go("/notifications")}>
                  <span><strong>{n.title}</strong><small>{n.meta}</small><small>{n.when}</small></span>
                  {n.status === "New" && <i className="dot" />}
                </button>
              </li>
            ))}
          </ul>
          <button className="link center" onClick={() => go("/notifications")}>View all notifications <ArrowRight size={12} /></button>
        </div>
      )}

      {panel === "p" && (
        <div className="dropdown panel panel-sm" role="menu" aria-label="Profile menu">
          <div className="modal-top"><Brand /><button className="icon-btn" aria-label="Close" onClick={() => setPanel(null)}><X size={14} /></button></div>
          <div className="me">
            <span className="avatar lg">{initials(profile.name)}</span>
            <span><strong>{profile.name}</strong><small>CR · CSE · 5th Sem</small></span>
          </div>
          {menu.map(([label, Icon, path]) => (
            <button key={label} className="menu-item" onClick={() => go(path)}><Icon size={14} />{label}</button>
          ))}
          <button className="menu-item" onClick={toggleTheme}>
            {theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}
            {theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          </button>
          <button className="menu-item" onClick={() => { setPanel(null); openModal("logout"); }}><LogOut size={14} />Logout</button>
        </div>
      )}
    </header>
  );
}

const TABS = [
  ["/", "Dashboard", LayoutGrid], ["/students", "Students", Users], ["/collect", "Collect Info", ClipboardList],
  ["/complaints", "Complaints", MessageCircle], ["/teacher", "Teacher Comms", Mail],
];
const MORE = [
  ["/announcements", "Class Announcements"], ["/meetings", "Meetings"], ["/requests", "Requests"],
  ["/notifications", "Notifications"], ["/profile", "My Profile"], ["/help", "Help and Support"],
];
const MORE_PATHS = [...MORE.map((m) => m[0]), "/settings", "/preferences"];

function BottomNav() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const nav = useNavigate();
  useEffect(() => { setOpen(false); }, [pathname]);
  const moreActive = MORE_PATHS.includes(pathname);

  return (
    <nav className="bottom-nav" aria-label="Main">
      {TABS.map(([to, label, Icon]) => (
        <NavLink key={to} to={to} end className={({ isActive }) => `tab ${isActive ? "active" : ""}`}>
          <Icon size={15} /><span>{label}</span>
        </NavLink>
      ))}
      <div className="more-wrap">
        <button className={`tab ${moreActive || open ? "active" : ""}`} onClick={() => setOpen(!open)} aria-expanded={open}>
          <MoreHorizontal size={15} /><span>More</span>
        </button>
        {open && (
          <>
            <div className="away" onClick={() => setOpen(false)} />
            <div className="dropdown more-menu">
              {MORE.map(([to, label]) => (
                <button key={to} className="menu-item" onClick={() => nav(to)}>{label}</button>
              ))}
            </div>
          </>
        )}
      </div>
    </nav>
  );
}

export default function Shell() {
  const { role, toastMsg } = useApp();
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  if (role !== "cr") return <Navigate to={role ? homeFor(role) : "/login"} replace />;
  return (
    <div className="app">
      <Header />
      <main className="main"><Outlet /></main>
      <BottomNav />
      <ModalHost />
      {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
    </div>
  );
}
