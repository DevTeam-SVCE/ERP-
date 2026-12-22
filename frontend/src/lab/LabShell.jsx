import { useEffect, useMemo, useRef, useState } from "react";
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRight, Archive, Bell, BookOpen, CalendarCheck, ChevronDown, FileText, LayoutGrid, LogOut, MoreHorizontal,
  Monitor, Search, Settings, Users, Wrench, X,
} from "lucide-react";
import { useApp } from "../store";
import { homeFor } from "../accounts";
import { useTheme } from "../theme";
import { LabProvider, useLab } from "./LabContext";
import { Frame, FormModal } from "../components/modals";
import shield from "../assets/svce-shield.png";
import "./lab.css";

const initials = (n) => n.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();

function Header() {
  const { d, markAllRead, markRead, openModal } = useLab();
  const { logout } = useApp();
  const nav = useNavigate();
  const loc = useLocation();
  const [panel, setPanel] = useState(null);
  const [q, setQ] = useState("");
  const ref = useRef(null);
  const [theme, setTheme] = useTheme();
  const unread = d.notifications.filter((n) => n.unread).length;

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
    if (!t) return [];
    const hit = (s) => s.toLowerCase().includes(t);
    return [
      ...d.assets.filter((a) => hit(`${a.id} ${a.name}`)).slice(0, 3).map((a) => ({ k: a.id, t: `${a.id} · ${a.name}`, c: "Asset", p: "/lab/inventory" })),
      ...d.tickets.filter((x) => hit(`${x.id} ${x.issue}`)).slice(0, 2).map((x) => ({ k: x.id, t: x.issue, c: "Ticket", p: "/lab/maintenance" })),
      ...d.loans.filter((x) => hit(`${x.id} ${x.item} ${x.to}`)).slice(0, 2).map((x) => ({ k: x.id, t: `${x.item} · ${x.to}`, c: "Loan", p: "/lab/issue-return" })),
      ...d.software.filter((x) => hit(x.name)).slice(0, 2).map((x) => ({ k: `s${x.id}`, t: x.name, c: "Software", p: "/lab/software" })),
    ].slice(0, 7);
  }, [q, d]);

  const go = (p) => { setPanel(null); setQ(""); nav(p); };
  const edit = () => openModal("editProfile");

  return (
    <header className="lb-header">
      <button className="lb-brand" onClick={() => nav("/lab")} aria-label="Go to dashboard">
        <img src={shield} alt="" />
        <span><strong>Sri Venkateshwara College of Engineering</strong><em>LAB TECHNICIAN PORTAL</em></span>
      </button>

      <div className="lb-search">
        <Search size={14} />
        <input ref={ref} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search workspace" aria-label="Search workspace" />
        <kbd>⌘ K</kbd>
        {q.trim() && (
          <div className="dropdown lb-results">
            {results.length === 0 ? <p className="muted sm pad">No matches for “{q}”.</p> : results.map((r) => (
              <button key={r.k} onClick={() => go(r.p)}><span>{r.t}</span><small>{r.c}</small></button>
            ))}
          </div>
        )}
      </div>

      <button className="lb-bell" aria-label="Notifications" onClick={() => setPanel(panel === "n" ? null : "n")}>
        <Bell size={16} />{unread > 0 && <i className="lb-dot" />}
      </button>
      <button className="lb-profile" onClick={() => setPanel(panel === "p" ? null : "p")} aria-label="My account">
        <span className="avatar lg">{initials(d.profile.name)}</span>
        <span><strong>{d.profile.name}</strong><small>{d.profile.role}</small></span>
        <ChevronDown size={14} />
      </button>

      {panel && <div className="away" onClick={() => setPanel(null)} />}

      {panel === "n" && (
        <div className="dropdown lb-panel" role="dialog" aria-label="Notifications">
          <div className="lb-panel-head">
            <div><h2>Notifications</h2><p className="muted sm">{unread} unread updates in your workspace</p></div>
            <button className="lb-x" aria-label="Close" onClick={() => setPanel(null)}><X size={14} /></button>
          </div>
          <ul className="lb-notifs">
            {d.notifications.map((n) => (
              <li key={n.id}>
                <button onClick={() => { markRead(n.id); go(n.to); }}>
                  {n.unread && <i className="lb-dot inline" />}
                  <span><strong>{n.title}</strong><small>{n.text}</small><small className="faint">{n.when}</small></span>
                </button>
              </li>
            ))}
          </ul>
          <button className="btn btn-primary lb-wide" onClick={markAllRead}>Mark All as Read</button>
        </div>
      )}

      {panel === "p" && (
        <div className="dropdown lb-panel lb-account" role="dialog" aria-label="My account">
          <div className="lb-panel-head">
            <h2>My account</h2>
            <button className="lb-x" aria-label="Close" onClick={() => setPanel(null)}><X size={14} /></button>
          </div>
          <div className="lb-who"><strong>{d.profile.name}</strong><small>Role: {d.profile.role}</small></div>
          <dl className="lb-dl">
            <dt>DEPARTMENT</dt><dd>{d.profile.dept}</dd>
            <dt>EMPLOYEE ID</dt><dd>{d.profile.empId}</dd>
            <dt>OFFICIAL EMAIL</dt><dd className={d.profile.email ? "" : "faint"}>{d.profile.email || "Not provided"}</dd>
            <dt>CONTACT INFORMATION</dt><dd className={d.profile.contact ? "" : "faint"}>{d.profile.contact || "Not provided"}</dd>
          </dl>
          <p className="muted sm">Add your email and contact in Edit Profile.</p>
          <button className="btn lb-wide" onClick={() => go("/lab/profile")}>My Profile <ArrowRight size={12} /></button>
          <button className="btn btn-primary lb-wide" onClick={() => { setPanel(null); edit(); }}>Edit Profile</button>
          <p className="lb-cap">APPEARANCE</p>
          <div className="lb-seg">
            <button className={theme === "light" ? "on" : ""} onClick={() => theme !== "light" && setTheme()}>Light mode</button>
            <button className={theme === "dark" ? "on" : ""} onClick={() => theme !== "dark" && setTheme()}>Dark mode</button>
          </div>
          <button className="btn lb-wide" onClick={() => { setPanel(null); openModal("logout"); }}>Logout</button>
        </div>
      )}
    </header>
  );
}

const TABS = [
  ["/lab", "Dashboard", LayoutGrid, true], ["/lab/exam", "Exam Student Allocation", Users],
  ["/lab/software", "Software List & Updates", Monitor], ["/lab/schedule", "Lab Schedule", BookOpen],
];
const MORE = [
  ["/lab/booking", "Lab Slot Booking", CalendarCheck], ["/lab/inventory", "Equipment Inventory", Archive],
  ["/lab/maintenance", "Maintenance", Wrench], ["/lab/issue-return", "Issue & Return", BookOpen],
  ["/lab/reports", "Reports & Insights", FileText], ["/lab/settings", "Settings", Settings],
];

function BottomNav() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const nav = useNavigate();
  const { openModal } = useLab();
  useEffect(() => { setOpen(false); }, [pathname]);
  const moreActive = MORE.some((m) => m[0] === pathname) || pathname === "/lab/profile";

  return (
    <nav className="lb-nav" aria-label="Main">
      {TABS.map(([to, label, Icon, end]) => (
        <NavLink key={to} to={to} end={end} className={({ isActive }) => `lb-tab ${isActive ? "active" : ""}`}>
          <Icon size={15} /><span>{label}</span>
        </NavLink>
      ))}
      <div className="lb-more-wrap">
        <button className={`lb-tab ${moreActive || open ? "active" : ""}`} onClick={() => setOpen(!open)} aria-expanded={open}>
          <MoreHorizontal size={15} /><span>More</span>
        </button>
        {open && (
          <>
            <div className="away" onClick={() => setOpen(false)} />
            <div className="dropdown lb-more" role="menu">
              <div className="lb-panel-head sm-head"><h2>More</h2><button className="lb-x" aria-label="Close" onClick={() => setOpen(false)}><X size={14} /></button></div>
              {MORE.map(([to, label, Icon]) => (
                <button key={to} className="lb-more-item" onClick={() => nav(to)}>
                  <span className="lb-ico"><Icon size={14} /></span>{label}<ArrowRight size={13} className="lb-arrow" />
                </button>
              ))}
              <button className="lb-more-item danger" onClick={() => { setOpen(false); openModal("logout"); }}>
                <span className="lb-ico"><LogOut size={14} /></span>Logout<ArrowRight size={13} className="lb-arrow" />
              </button>
            </div>
          </>
        )}
      </div>
    </nav>
  );
}

function Modals() {
  const { modal, closeModal, d, setProfile, patchTicket, patchSoftware, toast } = useLab();
  const { logout } = useApp();
  const nav = useNavigate();

  useEffect(() => {
    if (!modal) return;
    const h = (e) => e.key === "Escape" && closeModal();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [modal, closeModal]);
  if (!modal) return null;
  const { type, props } = modal;
  const close = <button className="btn" onClick={closeModal}>Close</button>;

  if (type === "form") return <FormModal key={props.title} {...props} onClose={closeModal} />;
  if (type === "editProfile")
    return (
      <FormModal
        title="Edit profile" sub="Add your official email and contact details."
        fields={[
          { name: "name", label: "Display name", value: d.profile.name, required: true },
          { name: "email", label: "Official email", type: "email", value: d.profile.email, placeholder: "name@svcengg.edu.in" },
          { name: "contact", label: "Contact number", value: d.profile.contact, placeholder: "Enter contact number" },
        ]}
        submit="Save profile" onClose={closeModal}
        onSubmit={(v) => { setProfile(v); toast("Profile updated."); }}
      />
    );
  if (type === "logout")
    return (
      <Frame
        title="Sign out of your workspace?" sub="You can sign in again with your college account." onClose={closeModal}
        footer={<>
          <button className="btn" onClick={closeModal}>Stay signed in</button>
          <button className="btn btn-primary" onClick={() => { closeModal(); logout(); nav("/logged-out"); }}>Sign out</button>
        </>}
      >
        <p className="muted sm" style={{ marginTop: 10 }}>Make sure you have saved any pending changes.</p>
      </Frame>
    );
  if (type === "ticket") {
    const t = d.tickets.find((x) => x.id === props.id);
    if (!t) return null;
    return (
      <Frame title={t.id} sub={t.issue} onClose={closeModal} footer={close}>
        <dl className="detail">
          <div className="detail-row"><dt>Location</dt><dd>{t.lab}</dd></div>
          <div className="detail-row"><dt>Priority</dt><dd>{t.priority}</dd></div>
          <div className="detail-row"><dt>Status</dt><dd>{t.status}</dd></div>
        </dl>
        <p className="lb-cap">UPDATE STATUS</p>
        <div className="lb-seg">
          {["Open", "In progress", "Resolved"].map((s) => (
            <button key={s} className={t.status === s ? "on" : ""} onClick={() => { patchTicket(t.id, { status: s }); toast(`Ticket marked ${s.toLowerCase()}.`); }}>{s}</button>
          ))}
        </div>
      </Frame>
    );
  }
  if (type === "asset") {
    const a = props.asset;
    return (
      <Frame title={a.id} sub={a.name} onClose={closeModal} footer={close}>
        <dl className="detail">
          <div className="detail-row"><dt>Location</dt><dd>{a.lab}</dd></div>
          <div className="detail-row"><dt>Category</dt><dd>{a.cat}</dd></div>
          <div className="detail-row"><dt>Status</dt><dd>{a.status}</dd></div>
        </dl>
      </Frame>
    );
  }
  if (type === "software") {
    const s = d.software.find((x) => x.id === props.id);
    if (!s) return null;
    return (
      <Frame
        title={s.name} sub={`Installed version ${s.ver}`} onClose={closeModal}
        footer={<>
          {close}
          {s.status === "Update reminder" && (
            <button className="btn btn-primary" onClick={() => { patchSoftware(s.id, { status: "Up to date", checked: new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) }); toast("Marked as updated."); closeModal(); }}>Mark as updated</button>
          )}
        </>}
      >
        <dl className="detail">
          <div className="detail-row"><dt>Target labs</dt><dd>{s.labs}</dd></div>
          <div className="detail-row"><dt>Last checked</dt><dd>{s.checked}</dd></div>
          <div className="detail-row"><dt>Status</dt><dd>{s.status}</dd></div>
        </dl>
      </Frame>
    );
  }
  if (type === "session") {
    const s = props.session;
    return (
      <Frame title={s.title} sub={props.day} onClose={closeModal} footer={close}>
        <dl className="detail">
          <div className="detail-row"><dt>Time</dt><dd>{s.time}</dd></div>
          <div className="detail-row"><dt>Location</dt><dd>{s.place}</dd></div>
          <div className="detail-row"><dt>Faculty</dt><dd>{s.faculty}</dd></div>
          <div className="detail-row"><dt>Status</dt><dd>{s.status}</dd></div>
        </dl>
      </Frame>
    );
  }
  return null;
}

export default function LabShell() {
  const { role } = useApp();
  if (role !== "lab") return <Navigate to={role ? homeFor(role) : "/login"} replace />;
  return (
    <LabProvider>
      <LabLayout />
    </LabProvider>
  );
}

function LabLayout() {
  const { toastMsg } = useLab();
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return (
    <div className="lb-app">
      <Header />
      <main className="lb-main"><Outlet /></main>
      <footer className="lb-foot"><span>SVCE Bengaluru · Computer Science and Engineering</span><span>Academic year 2026–27</span></footer>
      <BottomNav />
      <Modals />
      {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
    </div>
  );
}
