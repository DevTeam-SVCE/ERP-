// Class Representative portal: shared layout (src/ui/AppLayout.jsx) with the
// CR menu, search, notifications and profile.
import { useEffect } from "react";
import { Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Bell, ClipboardList, HelpCircle, LayoutGrid, Mail, Megaphone, MessageCircle, Settings, User, Users, CalendarDays, FileText } from "lucide-react";
import { useApp } from "../store";
import { homeFor } from "../accounts";
import AppLayout from "../ui/AppLayout";
import { SampleBanner, Toast } from "../ui/components";
import { useRouteItems } from "../ui/nav";
import ModalHost from "./modals";

const SOURCES = [
  ["students", "/students", "Student"], ["complaints", "/complaints", "Complaint"],
  ["collections", "/collect", "Collection"], ["meetings", "/meetings", "Meeting"],
  ["teacher", "/teacher", "Message"],
];

const TABS = [
  { to: "/", label: "Dashboard", icon: LayoutGrid, end: true },
  { to: "/students", label: "Students", icon: Users },
  { to: "/collect", label: "Collect Info", short: "Collect", icon: ClipboardList },
  { to: "/complaints", label: "Complaints", icon: MessageCircle },
  { to: "/teacher", label: "Teacher Comms", short: "Teacher", icon: Mail },
];
const MORE = [
  { to: "/announcements", label: "Class Announcements", icon: Megaphone },
  { to: "/meetings", label: "Meetings", icon: CalendarDays },
  { to: "/requests", label: "Requests", icon: FileText },
  { to: "/timetable", label: "Timetable", icon: CalendarDays },
  { to: "/notifications", label: "Notifications", icon: Bell },
  { to: "/profile", label: "My Profile", icon: User },
  { to: "/settings", label: "Account Settings", icon: Settings },
  { to: "/preferences", label: "Notification Preferences", icon: Bell },
  { to: "/help", label: "Help and Support", icon: HelpCircle },
];

export default function Shell() {
  const { role, toastMsg, data, unread, profile, openModal, markAllRead } = useApp();
  const { pathname } = useLocation();
  const nav = useNavigate();
  const tabs = useRouteItems(TABS);
  const more = useRouteItems(MORE);
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  if (role !== "cr") return <Navigate to={role ? homeFor(role) : "/login"} replace />;

  const find = (q) => {
    const t = q.toLowerCase();
    const pages = [...TABS, ...MORE].filter((p) => p.label.toLowerCase().includes(t))
      .map((p) => ({ key: `page-${p.to}`, label: p.label, hint: "Page", onSelect: () => nav(p.to) }));
    const records = SOURCES.flatMap(([key, path, kind]) => data[key]
      .filter((i) => `${i.title} ${i.meta ?? ""} ${i.sub ?? ""}`.toLowerCase().includes(t))
      .map((i) => ({ key: `${key}-${i.id}`, label: i.title, hint: kind, onSelect: () => nav(path) })));
    return [...pages, ...records];
  };

  return (
    <AppLayout
      portal="Class Representative"
      onHome={() => nav("/")}
      nav={tabs}
      more={more}
      moreActive={more.some((m) => m.active)}
      search={{ placeholder: "Search students, requests, announcements…", find }}
      notifications={{
        sample: true,
        unread,
        onMarkAll: markAllRead,
        footer: { label: "View all notifications", onSelect: () => nav("/notifications") },
        items: data.notifications.map((n) => ({
          key: n.id, title: n.title, text: n.meta, when: n.when, unread: n.status === "New", onSelect: () => nav("/notifications"),
        })),
      }}
      profile={{
        name: profile.name,
        sub: `CR · ${profile.cls}`,
        details: [["Email", profile.email], ["Class", profile.cls]],
        items: [
          { key: "profile", label: "My Profile", icon: User, onSelect: () => nav("/profile") },
          { key: "settings", label: "Account Settings", icon: Settings, onSelect: () => nav("/settings") },
          { key: "prefs", label: "Notification Preferences", icon: Bell, onSelect: () => nav("/preferences") },
          { key: "help", label: "Help and Support", icon: HelpCircle, onSelect: () => nav("/help") },
        ],
      }}
      onLogout={() => openModal("logout")}
      banner={<SampleBanner>Dashboard, Requests, Class Announcements and Timetable show live data. Students, Collect Info, Complaints, Teacher Comms, Meetings and Notifications are still sample data.</SampleBanner>}
    >
      <Outlet />
      <ModalHost />
      <Toast message={toastMsg} />
    </AppLayout>
  );
}
