// HOD portal: the unified-frontend HOD screens (src/rn/screens/hod), as they
// were, inside the shared layout. Route names, screens and menu are the old
// HODPortal navigator's and HODDrawerContent's (unified-frontend/src/portals/hod).
import { useEffect } from "react";
import { BarChart3, Calendar, CalendarClock, CheckCheck, Flame, History, Inbox, LayoutGrid, Send, Users, Grid3x3 } from "lucide-react";
import { HodApprovals, HodSections } from "../../academic/HodScreens";
import { HodToday } from "../../academic/Overview";
import { InboxPage, MinePage } from "../../requests/screens";
import RnPortal from "../RnPortal";
import { useApp } from "../../store";
import { legacyUser } from "../legacyUser";
import { AuthProvider, useAuth } from "../../rn/context/hod/AuthContext";
import { ThemeProvider } from "../../rn/context/hod/ThemeContext";
import { lightTheme, darkTheme } from "../../rn/theme/hodTheme";
import SnackbarHost from "../../rn/components/hod/ui/SnackbarHost";

import HODDashboard from "../../rn/screens/hod/HODDashboard";
import FacultyProfile from "../../rn/screens/hod/FacultyProfile";
import AddEditFaculty from "../../rn/screens/hod/AddEditFaculty";
import StudentManagement from "../../rn/screens/hod/StudentManagement";
import CoordinatorManagement from "../../rn/screens/hod/CoordinatorManagement";
import ActivitiesPage from "../../rn/screens/hod/activities/ActivitiesPage";
import FacultyAllocation from "../../rn/screens/hod/FacultyAllocation";
import ActivityLog from "../../rn/screens/hod/ActivityLog";
import MeetingManagement from "../../rn/screens/hod/MeetingManagement";
import HODAnalytics from "../../rn/screens/hod/Analytics";
import DataAndManagement from "../../rn/screens/hod/DataAndManagement";
import SchedulesAndMeetings from "../../rn/screens/hod/SchedulesAndMeetings";
import CreateMeetingScreen from "../../rn/screens/hod/meeting/CreateMeetingScreen";
import MeetingDetailsScreen from "../../rn/screens/hod/meeting/MeetingDetailsScreen";
import EditMeetingScreen from "../../rn/screens/hod/meeting/EditMeetingScreen";

const SCREENS = [
  { name: "HODDashboard", path: "dashboard", component: (p) => <><HodToday /><HODDashboard {...p} /></>, title: "Dashboard" },
  { name: "FacultyManagement", path: "data", component: DataAndManagement, title: "Data & Management" },
  { name: "StudentManagement", path: "data/students", component: StudentManagement, title: "Student Management" },
  { name: "CoordinatorManagement", path: "data/coordinators", component: CoordinatorManagement, title: "Coordinator Management" },
  { name: "FacultyProfile", path: "data/faculty/profile", component: FacultyProfile, title: "Faculty Profile" },
  { name: "FacultyAdd", path: "data/faculty/new", component: AddEditFaculty, title: "Add Faculty" },
  { name: "FacultyEdit", path: "data/faculty/edit", component: AddEditFaculty, title: "Edit Faculty" },
  { name: "FacultyAllocation", path: "allocation", component: FacultyAllocation, title: "Faculty Allocation" },
  { name: "Activities", path: "activities", component: ActivitiesPage, title: "Student Activities" },
  { name: "HODAnalytics", path: "analytics", component: HODAnalytics, title: "Analytics" },
  { name: "MySchedules", path: "schedules", component: SchedulesAndMeetings, title: "My Schedules" },
  { name: "MeetingManagement", path: "schedules/meetings", component: MeetingManagement, title: "Meeting Management" },
  { name: "CreateMeeting", path: "schedules/meetings/new", component: CreateMeetingScreen, title: "Create Meeting" },
  { name: "MeetingDetails", path: "schedules/meetings/details", component: MeetingDetailsScreen, title: "Meeting Details" },
  { name: "EditMeeting", path: "schedules/meetings/edit", component: EditMeetingScreen, title: "Edit Meeting" },
  { name: "ActivityLog", path: "activity", component: ActivityLog, title: "Activity Log" },
  { name: "HodSections", path: "sections", component: HodSections, title: "Sections" },
  { name: "HodApprovals", path: "approvals", component: HodApprovals, title: "IA & Attendance Approvals" },
  { name: "HodRequests", path: "requests", component: () => <InboxPage title="Requests" sub="Student and faculty requests waiting for the HOD" />, title: "Requests" },
  { name: "HodMyRequests", path: "my-requests", component: () => <MinePage />, title: "My Requests" },
];

const SECTIONS = [
  { title: null, items: [
    { name: "HODDashboard", label: "Dashboard", icon: LayoutGrid },
    { name: "FacultyManagement", label: "Data & Management", icon: Users,
      also: ["StudentManagement", "CoordinatorManagement", "FacultyProfile", "FacultyAdd", "FacultyEdit"] },
    { name: "FacultyAllocation", label: "Faculty Allocation", icon: CalendarClock },
    { name: "Activities", label: "Activities", icon: Flame },
    { name: "HODAnalytics", label: "Analytics", icon: BarChart3 },
    { name: "MySchedules", label: "My Schedules", icon: Calendar,
      also: ["MeetingManagement", "CreateMeeting", "MeetingDetails", "EditMeeting"] },
    { name: "ActivityLog", label: "Activity Log", icon: History },
  ] },
  { title: "Academic workflow", items: [
    { name: "HodSections", label: "Sections", icon: Grid3x3 },
    { name: "HodApprovals", label: "IA & Attendance Approvals", icon: CheckCheck },
    { name: "HodRequests", label: "Requests", icon: Inbox },
    { name: "HodMyRequests", label: "My Requests", icon: Send },
  ] },
];

const Providers = ({ children }) => <AuthProvider><ThemeProvider>{children}</ThemeProvider></AuthProvider>;

// Puts the shared session into the old HOD AuthContext, then shows the screens.
function Bridge({ children }) {
  const { user } = useApp();
  const { login, isAuthenticated, isLoading } = useAuth();
  useEffect(() => { if (user && !isLoading) login(legacyUser(user, { isHOD: true }), "shared-session"); }, [user, isLoading, login]);
  if (isLoading || !isAuthenticated) return null;
  return <>{children}<SnackbarHost /></>;
}

export default function HodApp({ onSignOut }) {
  return (
    <RnPortal portal="HOD" base="/hod" home="HODDashboard" screens={SCREENS} sections={SECTIONS}
      Providers={Providers} Bridge={Bridge} paperTheme={{ light: lightTheme, dark: darkTheme }} onSignOut={onSignOut} />
  );
}
