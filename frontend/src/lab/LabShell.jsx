import { useEffect } from "react";
import { Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Archive, BookOpen, CalendarCheck, FileText, LayoutGrid, Monitor, Settings, User, UserPen, Users, Wrench,
} from "lucide-react";
import { useApp } from "../store";
import { homeFor } from "../accounts";
import { LabProvider, useLab } from "./LabContext";
import { Frame, FormModal } from "../components/modals";
import AppLayout from "../ui/AppLayout";
import { SampleBanner, Toast, sampleOnly } from "../ui/components";
import { useRouteItems } from "../ui/nav";
import { useApi } from "../api/live";
import "./lab.css";

const S = "Sample";
const TABS = [
  { to: "/lab", label: "Dashboard", icon: LayoutGrid, end: true },
  { to: "/lab/inventory", label: "Equipment & Stock", short: "Equipment", icon: Archive },
  { to: "/lab/maintenance", label: "Issues", icon: Wrench },
  { to: "/lab/schedule", label: "Lab Schedule", short: "Schedule", icon: BookOpen, tag: S },
];
const MORE = [
  { to: "/lab/exam", label: "Exam Student Allocation", icon: Users, tag: S },
  { to: "/lab/software", label: "Software List & Updates", icon: Monitor, tag: S },
  { to: "/lab/booking", label: "Lab Slot Booking", icon: CalendarCheck, tag: S },
  { to: "/lab/issue-return", label: "Issue & Return", icon: BookOpen, tag: S },
  { to: "/lab/reports", label: "Reports & Insights", icon: FileText, tag: S },
  { to: "/lab/settings", label: "Settings", icon: Settings, tag: S },
];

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
        onSubmit={(v) => { setProfile(v); toast(sampleOnly("Profile updated.")); }}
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
            <button key={s} className={t.status === s ? "on" : ""} onClick={() => { patchTicket(t.id, { status: s }); toast(sampleOnly(`Ticket marked ${s.toLowerCase()}.`)); }}>{s}</button>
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
            <button className="btn btn-primary" onClick={() => { patchSoftware(s.id, { status: "Up to date", checked: new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) }); toast(sampleOnly("Marked as updated.")); closeModal(); }}>Mark as updated</button>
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
  const { toastMsg, d, markAllRead, markRead, openModal, setProfile } = useLab();
  const { user } = useApp();
  // Header name and footer come from the session and the lab API, not the sample seed.
  const live = useApi("/lab/dashboard", undefined, { maxAge: 15000 }).data;
  const ay = useApi("/settings/academic-year", undefined, { maxAge: 300000 }).data;
  useEffect(() => {
    if (!user) return;
    setProfile({ name: live?.technician?.name || user.name || user.username, empId: live?.technician?.employeeId || "", email: user.email || "", dept: live?.labs?.[0]?.department || "" });
  }, [user, live]); // setProfile is a new function each render: not a dependency
  const { pathname } = useLocation();
  const nav = useNavigate();
  const tabs = useRouteItems(TABS);
  const more = useRouteItems(MORE);
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  const unread = d.notifications.filter((n) => n.unread).length;

  const find = (q) => {
    const t = q.toLowerCase();
    const hit = (s) => s.toLowerCase().includes(t);
    return [
      ...[...TABS, ...MORE].filter((p) => hit(p.label)).map((p) => ({ key: p.to, label: p.label, hint: "Page", onSelect: () => nav(p.to) })),
      ...d.assets.filter((a) => hit(`${a.id} ${a.name}`)).slice(0, 3).map((a) => ({ key: a.id, label: `${a.id} · ${a.name}`, hint: "Asset", onSelect: () => nav("/lab/inventory") })),
      ...d.tickets.filter((x) => hit(`${x.id} ${x.issue}`)).slice(0, 2).map((x) => ({ key: x.id, label: x.issue, hint: "Ticket", onSelect: () => nav("/lab/maintenance") })),
      ...d.loans.filter((x) => hit(`${x.id} ${x.item} ${x.to}`)).slice(0, 2).map((x) => ({ key: x.id, label: `${x.item} · ${x.to}`, hint: "Loan", onSelect: () => nav("/lab/issue-return") })),
      ...d.software.filter((x) => hit(x.name)).slice(0, 2).map((x) => ({ key: `s${x.id}`, label: x.name, hint: "Software", onSelect: () => nav("/lab/software") })),
    ];
  };

  return (
    <AppLayout
      portal="Lab Technician Portal"
      onHome={() => nav("/lab")}
      nav={tabs}
      more={more}
      moreActive={more.some((m) => m.active) || pathname === "/lab/profile"}
      search={{ placeholder: "Search workspace", find }}
      notifications={{
        sample: true,
        unread,
        onMarkAll: markAllRead,
        items: d.notifications.map((n) => ({
          key: n.id, title: n.title, text: n.text, when: n.when, unread: n.unread, onSelect: () => { markRead(n.id); nav(n.to); },
        })),
      }}
      profile={{
        name: d.profile.name,
        sub: d.profile.role,
        details: [["Department", d.profile.dept], ["Employee ID", d.profile.empId], ["Official email", d.profile.email || "Not provided"], ["Contact", d.profile.contact || "Not provided"]],
        note: "Add your email and contact in Edit Profile.",
        items: [
          { key: "me", label: "My Profile", icon: User, onSelect: () => nav("/lab/profile") },
          { key: "edit", label: "Edit Profile", icon: UserPen, onSelect: () => openModal("editProfile") },
        ],
      }}
      onLogout={() => openModal("logout")}
      banner={<SampleBanner>Dashboard, Equipment &amp; Stock and Issues show live data for your lab. Pages marked Sample are not connected to the backend yet.</SampleBanner>}
      footer={<><span>SVCE Bengaluru{live?.labs?.length ? ` · ${live.labs.map((l) => l.labCode).join(", ")}` : ""}</span><span>{ay?.academicYear ? `Academic year ${ay.academicYear}` : ""}</span></>}
    >
      <Outlet />
      <Modals />
      <Toast message={toastMsg} />
    </AppLayout>
  );
}
