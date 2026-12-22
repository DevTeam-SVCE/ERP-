import { useEffect } from "react";
import { Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { BarChart3, Briefcase, Calendar, CheckSquare, ClipboardList, FileText, KeyRound, LayoutGrid, UserPen } from "lucide-react";
import { useApp } from "../store";
import { homeFor } from "../accounts";
import { FacProvider, useFac } from "./FacContext";
import { FacModals } from "./FacModals";
import AppLayout from "../ui/AppLayout";
import { SampleBanner, Toast } from "../ui/components";
import { pageSearch, useRouteItems } from "../ui/nav";
import "./fac.css";

export const initials = (n) => n.replace("Dr. ", "").split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();

const PAGES = [
  ["Dashboard", "/faculty"], ["Activity Log", "/faculty/activity"], ["Schedule", "/faculty/schedule"], ["Full Timetable", "/faculty/timetable"],
  ["Attendance", "/faculty/attendance"], ["IA Marks", "/faculty/ia-marks"], ["Assignments", "/faculty/assignments"], ["Create New Assignment", "/faculty/assignments/new"],
  ["Workspace", "/faculty/workspace"], ["Edit Profile", "/faculty/profile"], ["Change Password", "/faculty/password"],
].map(([label, to]) => ({ label, to }));

const TABS = [
  { to: "/faculty", label: "Dashboard", icon: LayoutGrid, end: true },
  { to: "/faculty/activity", label: "Activity Log", short: "Activity", icon: ClipboardList },
  { to: "/faculty/schedule", label: "Schedule", icon: Calendar, also: ["/faculty/timetable"] },
  { to: "/faculty/attendance", label: "Attendance", icon: CheckSquare },
];
const MORE = [
  { to: "/faculty/assignments", label: "Assignments", icon: FileText },
  { to: "/faculty/workspace", label: "Workspace", icon: Briefcase },
  { to: "/faculty/ia-marks", label: "IA Marks", icon: BarChart3 },
];

export default function FacShell() {
  const { role } = useApp();
  if (role !== "faculty") return <Navigate to={role ? homeFor(role) : "/login"} replace />;
  return (<FacProvider><Layout /></FacProvider>);
}

function Layout() {
  const { toastMsg, profile, announcements, annRead, setAnnRead, openModal, log } = useFac();
  const { logout } = useApp();
  const nav = useNavigate();
  const { pathname } = useLocation();
  const tabs = useRouteItems(TABS);
  const more = useRouteItems(MORE);
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return (
    <div className="fc-app">
      <AppLayout
        portal="Faculty Portal"
        onHome={() => nav("/faculty")}
        nav={tabs}
        more={more}
        moreActive={more.some((m) => m.active) || ["/faculty/profile", "/faculty/password"].includes(pathname)}
        search={{ placeholder: "Search your workspace", find: pageSearch(PAGES, nav) }}
        notifications={{
          title: "Announcements",
          sample: true,
          unread: annRead ? 0 : announcements.length,
          items: announcements.map((a) => ({
            key: a.id, title: a.title, text: a.line, unread: !annRead,
            onSelect: () => { setAnnRead(true); openModal("announcement", { a }); },
          })),
        }}
        profile={{
          name: profile.name,
          sub: profile.designation,
          details: [["Faculty ID", profile.facId], ["Department", profile.dept], ["Email", profile.email], ["Phone", profile.phone]],
          items: [
            { key: "edit", label: "Edit Profile", icon: UserPen, onSelect: () => { log("Opened faculty profile", "Profile & Account", "Profile"); nav("/faculty/profile"); } },
            { key: "pw", label: "Change Password", icon: KeyRound, onSelect: () => nav("/faculty/password") },
          ],
        }}
        onLogout={async () => { await logout(); nav("/logged-out"); }}
        banner={<SampleBanner>Faculty screens are not connected to the backend yet, except Change Password. Nothing else here is real data.</SampleBanner>}
      >
        <Outlet />
        <FacModals />
        <Toast message={toastMsg} />
      </AppLayout>
    </div>
  );
}
