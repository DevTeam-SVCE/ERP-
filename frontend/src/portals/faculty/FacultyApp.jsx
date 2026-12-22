// Faculty portal: the unified-frontend Faculty screens (src/rn/screens/faculty),
// as they were, inside the shared layout. Route names, screens and menu are the
// old FacultyPortal navigator's and FacultyDrawerContent's. The new design's
// Workspaces and Full Timetable stay in the menu, marked "Sample data".
import { useEffect } from "react";
import { Award, BarChart3, BookOpen, Briefcase, Calendar, CalendarRange, CheckSquare, ClipboardList, History, Inbox, LayoutGrid, School, Send, UserPen } from "lucide-react";
import { ClassTeacherSection, FacultyClasses } from "../../academic/FacultyScreens";
import { FacultyToday } from "../../academic/Overview";
import { InboxPage, MinePage } from "../../requests/screens";
import RnPortal from "../RnPortal";
import { useApp } from "../../store";
import { legacyUser } from "../legacyUser";
import { AuthProvider, useAuth } from "../../rn/context/faculty/AuthContext";
import { ThemeProvider } from "../../rn/context/faculty/ThemeContext";
import { lightTheme, darkTheme } from "../../rn/theme/facultyTheme";
import SnackbarHost from "../../rn/components/faculty/ui/SnackbarHost";

import Dashboard from "../../rn/screens/faculty/Dashboard";
import MyProfile from "../../rn/screens/faculty/MyProfile";
import Assignments from "../../rn/screens/faculty/Assignments";
import Attendance from "../../rn/screens/faculty/Attendance";
import IAMarks from "../../rn/screens/faculty/IAMarks";
import Meetings from "../../rn/screens/faculty/Meetings";
import SchedulesAndMeetings from "../../rn/screens/faculty/SchedulesAndMeetings";
import FacultyMeetingDetails from "../../rn/screens/faculty/meeting/MeetingDetailsScreen";
import FacultyCreateMeeting from "../../rn/screens/faculty/meeting/CreateMeetingScreen";
import FacultyEditMeeting from "../../rn/screens/faculty/meeting/EditMeetingScreen";
import ActivityLog from "../../rn/screens/faculty/ActivityLog";
import FacultyAnalytics from "../../rn/screens/faculty/Analytics";

// New-design sample screens (not connected to the backend yet)
import { FacProvider } from "../../faculty/FacContext";
import { FacModals } from "../../faculty/FacModals";
import { FullTimetable, Schedule as SampleSchedule, Workspace, WorkspaceDetail } from "../../faculty/FacPages1";
import "../../faculty/fac.css";

const sample = (C) => function SampleScreen() {
  return <div className="erp"><FacProvider><C /><FacModals /></FacProvider></div>;
};
const SAMPLE = "Sample data: this screen is not connected to the backend yet.";

const SCREENS = [
  { name: "FacultyDashboard", path: "dashboard", component: (p) => <><FacultyToday /><Dashboard {...p} /></>, title: "Dashboard" },
  { name: "Assignments", path: "assignments", component: Assignments, title: "Assignments" },
  { name: "Attendance", path: "attendance", component: Attendance, title: "Attendance" },
  { name: "IAMarks", path: "ia-marks", component: IAMarks, title: "IA Marks" },
  { name: "MySchedules", path: "schedules", component: SchedulesAndMeetings, title: "My Schedules" },
  { name: "Meetings", path: "schedules/meetings", component: Meetings, title: "Meetings" },
  { name: "FacultyMeetingDetails", path: "schedules/meetings/details", component: FacultyMeetingDetails, title: "Meeting Details" },
  { name: "FacultyCreateMeeting", path: "schedules/meetings/new", component: FacultyCreateMeeting, title: "Create Meeting" },
  { name: "FacultyEditMeeting", path: "schedules/meetings/edit", component: FacultyEditMeeting, title: "Edit Meeting" },
  { name: "FacultyAnalytics", path: "analytics", component: FacultyAnalytics, title: "Analytics" },
  { name: "ActivityLog", path: "activity", component: ActivityLog, title: "Activity Log" },
  { name: "MyProfile", path: "profile", component: MyProfile, title: "My Profile" },
  { name: "FacClasses", path: "classes", component: FacultyClasses, title: "My Classes" },
  { name: "FacSection", path: "my-section", component: ClassTeacherSection, title: "My Section" },
  { name: "FacRequests", path: "requests", component: () => <InboxPage title="Requests" sub="Requests waiting for you as class teacher, mentor or lab in-charge" />, title: "Requests" },
  { name: "FacMyRequests", path: "my-requests", component: () => <MinePage />, title: "My Requests" },
  { name: "Workspaces", path: "workspace", component: sample(Workspace), title: "Workspaces", sample: SAMPLE },
  { name: "WorkspaceDetail", path: "workspace/:kind", component: sample(WorkspaceDetail), title: "Workspace", sample: SAMPLE },
  { name: "FullTimetable", path: "timetable", component: sample(FullTimetable), title: "Full Timetable", sample: SAMPLE },
  { name: "SampleSchedule", path: "schedule", component: sample(SampleSchedule), title: "Class Timetable", sample: SAMPLE },
];

const SECTIONS = [
  { title: null, items: [
    { name: "FacultyDashboard", label: "Dashboard", icon: LayoutGrid },
    { name: "Assignments", label: "Assignments", icon: ClipboardList },
    { name: "Attendance", label: "Attendance", icon: CheckSquare },
    { name: "IAMarks", label: "IA Marks", icon: Award },
    { name: "MySchedules", label: "My Schedules", icon: Calendar,
      also: ["Meetings", "FacultyMeetingDetails", "FacultyCreateMeeting", "FacultyEditMeeting"] },
    { name: "FacultyAnalytics", label: "Analytics", icon: BarChart3 },
    { name: "ActivityLog", label: "Activity Log", icon: History },
    { name: "MyProfile", label: "My Profile", icon: UserPen },
  ] },
  { title: "Academic workflow", items: [
    { name: "FacClasses", label: "My Classes", icon: BookOpen },
    { name: "FacSection", label: "My Section", icon: School },
    { name: "FacRequests", label: "Requests", icon: Inbox },
    { name: "FacMyRequests", label: "My Requests", icon: Send },
  ] },
  { title: "Sample data", items: [
    { name: "Workspaces", label: "Workspaces", icon: Briefcase, tag: "Sample data", also: ["WorkspaceDetail", "SampleSchedule"] },
    { name: "FullTimetable", label: "Full Timetable", icon: CalendarRange, tag: "Sample data" },
  ] },
];

const Providers = ({ children }) => <AuthProvider><ThemeProvider>{children}</ThemeProvider></AuthProvider>;

function Bridge({ children }) {
  const { user } = useApp();
  const { login, isAuthenticated, isLoading } = useAuth();
  useEffect(() => { if (user && !isLoading) login(legacyUser(user, { isHOD: false }), "shared-session"); }, [user, isLoading, login]);
  if (isLoading || !isAuthenticated) return null;
  return <>{children}<SnackbarHost /></>;
}

export default function FacultyApp({ onSignOut }) {
  return (
    <RnPortal portal="Faculty" base="/faculty" home="FacultyDashboard" screens={SCREENS} sections={SECTIONS}
      Providers={Providers} Bridge={Bridge} paperTheme={{ light: lightTheme, dark: darkTheme }} onSignOut={onSignOut} />
  );
}
