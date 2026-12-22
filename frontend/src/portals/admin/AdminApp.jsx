// Admin portal: the unified-frontend Admin screens (src/rn/screens/admin), as
// they were, inside the shared layout. Route names and screens are the old
// AdminPortal navigator's (unified-frontend/src/portals/admin/AdminPortal.tsx).
import { Activity, BarChart3, CalendarDays, FolderOpen, LayoutGrid, Settings, ArrowLeftRight, Wallet } from "lucide-react";
import RnPortal from "../RnPortal";
import { AuthProvider } from "../../rn/context/admin/AuthContext";
import { ThemeProvider } from "../../rn/context/admin/ThemeContext";
import { paperTheme, paperDarkTheme } from "../../rn/theme/adminTheme";

import DashboardScreen from "../../rn/screens/admin/Dashboard/DashboardScreen";
import StudentListScreen from "../../rn/screens/admin/StudentRegistry/StudentListScreen";
import AddStudentScreen from "../../rn/screens/admin/StudentRegistry/AddStudentScreen";
import EditStudentScreen from "../../rn/screens/admin/StudentRegistry/EditStudentScreen";
import StudentDetailsScreen from "../../rn/screens/admin/StudentRegistry/StudentDetailsScreen";
import TransferStudentScreen from "../../rn/screens/admin/TransferStudent/TransferStudentScreen";
import RegistryScreen from "../../rn/screens/admin/Registry/RegistryScreen";
import AnalyticsScreen from "../../rn/screens/admin/Analytics/AnalyticsScreen";
import MyProfileScreen from "../../rn/screens/admin/MyProfile/MyProfileScreen";
import FeeScreen from "../../rn/screens/admin/Fee/FeeScreen";
import AcademicFeeScreen from "../../rn/screens/admin/Fee/AcademicFeeScreen";
import FeeStubScreen from "../../rn/screens/admin/Fee/FeeStubScreen";
import ActivityLogScreen from "../../rn/screens/admin/ActivityLog/ActivityLogScreen";
import AdminUsersScreen from "../../rn/screens/admin/AdminUsers/AdminUsersScreen";
import SettingsAndUsersScreen from "../../rn/screens/admin/Settings/SettingsAndUsersScreen";
import TransferredStudentsScreen from "../../rn/screens/admin/TransferredStudents/TransferredStudentsScreen";
import FacultyListScreen from "../../rn/screens/admin/FacultyRegistry/FacultyListScreen";
import AddFacultyScreen from "../../rn/screens/admin/FacultyRegistry/AddFacultyScreen";
import EditFacultyScreen from "../../rn/screens/admin/FacultyRegistry/EditFacultyScreen";
import FacultyDetailsScreen from "../../rn/screens/admin/FacultyRegistry/FacultyDetailsScreen";
import NonTeachingStaffListScreen from "../../rn/screens/admin/NonTeachingStaffRegistry/NonTeachingStaffListScreen";
import AddNonTeachingStaffScreen from "../../rn/screens/admin/NonTeachingStaffRegistry/AddNonTeachingStaffScreen";
import EditNonTeachingStaffScreen from "../../rn/screens/admin/NonTeachingStaffRegistry/EditNonTeachingStaffScreen";
import NonTeachingStaffDetailsScreen from "../../rn/screens/admin/NonTeachingStaffRegistry/NonTeachingStaffDetailsScreen";
import SchedulesAndMeetingsScreen from "../../rn/screens/admin/Schedules/SchedulesAndMeetingsScreen";
import MeetingManagementScreen from "../../rn/screens/admin/MeetingManagement/MeetingManagementScreen";
import CreateMeetingScreen from "../../rn/screens/admin/MeetingManagement/CreateMeetingScreen";
import MeetingDetailsScreen from "../../rn/screens/admin/MeetingManagement/MeetingDetailsScreen";
import EditMeetingScreen from "../../rn/screens/admin/MeetingManagement/EditMeetingScreen";

// [route name, URL path, component, title, initialParams]
export const ADMIN_SCREENS = [
  ["Dashboard", "dashboard", DashboardScreen, "Dashboard"],
  ["Registry", "registry", RegistryScreen, "Registry"],
  ["StudentList", "registry/students", StudentListScreen, "Students"],
  ["AddStudent", "registry/students/new", AddStudentScreen, "Add student"],
  ["EditStudent", "registry/students/edit", EditStudentScreen, "Edit student"],
  ["StudentDetails", "registry/students/details", StudentDetailsScreen, "Student details"],
  ["FacultyList", "registry/faculty", FacultyListScreen, "Faculty"],
  ["AddFaculty", "registry/faculty/new", AddFacultyScreen, "Add faculty"],
  ["EditFaculty", "registry/faculty/edit", EditFacultyScreen, "Edit faculty"],
  ["FacultyDetails", "registry/faculty/details", FacultyDetailsScreen, "Faculty details"],
  ["NonTeachingStaffList", "registry/staff", NonTeachingStaffListScreen, "Non-teaching staff"],
  ["AddNonTeachingStaff", "registry/staff/new", AddNonTeachingStaffScreen, "Add staff"],
  ["EditNonTeachingStaff", "registry/staff/edit", EditNonTeachingStaffScreen, "Edit staff"],
  ["NonTeachingStaffDetails", "registry/staff/details", NonTeachingStaffDetailsScreen, "Staff details"],
  ["TransferStudent", "transfer", TransferStudentScreen, "Transfer student"],
  ["TransferredStudents", "transfer/history", TransferredStudentsScreen, "Transferred students"],
  ["Fee", "fees", FeeScreen, "Fee management"],
  ["AcademicFee", "fees/academic", AcademicFeeScreen, "Academic fees"],
  ["TuitionFee", "fees/tuition", FeeStubScreen, "Tuition fees", { title: "Tuition Fees", icon: "currency-inr", description: "Coming soon." }],
  ["ExamFee", "fees/exam", FeeStubScreen, "Exam fees", { title: "Exam Fees", icon: "clipboard-text-outline", description: "Coming soon." }],
  ["TransportFee", "fees/transport", FeeStubScreen, "Transport fees", { title: "Transport Fees", icon: "bus-outline", description: "Coming soon." }],
  ["HostelFee", "fees/hostel", FeeStubScreen, "Hostel fees", { title: "Hostel Fees", icon: "home-city-outline", description: "Coming soon." }],
  ["Analytics", "analytics", AnalyticsScreen, "Analytics"],
  ["ActivityLog", "activity", ActivityLogScreen, "Activity log"],
  ["Settings", "settings", SettingsAndUsersScreen, "Settings"],
  ["AdminUsers", "settings/admin-users", AdminUsersScreen, "Admin users"],
  ["MyProfile", "profile", MyProfileScreen, "My profile"],
  ["MySchedules", "schedules", SchedulesAndMeetingsScreen, "My schedules"],
  ["MeetingManagement", "schedules/meetings", MeetingManagementScreen, "Meetings"],
  ["CreateMeeting", "schedules/meetings/new", CreateMeetingScreen, "Create meeting"],
  ["MeetingDetails", "schedules/meetings/details", MeetingDetailsScreen, "Meeting details"],
  ["EditMeeting", "schedules/meetings/edit", EditMeetingScreen, "Edit meeting"],
].map(([name, path, component, title, initialParams]) => ({ name, path, component, title, initialParams }));

// The old Admin sidebar (components/Sidebar/Sidebar.tsx NAV_ITEMS), same order and highlighting.
const SECTIONS = [
  { title: null, items: [
    { name: "Dashboard", label: "Dashboard", icon: LayoutGrid },
    { name: "Registry", label: "Registry", icon: FolderOpen, also: ["StudentList", "AddStudent", "EditStudent", "StudentDetails", "FacultyList", "AddFaculty", "EditFaculty", "FacultyDetails", "NonTeachingStaffList", "AddNonTeachingStaff", "EditNonTeachingStaff", "NonTeachingStaffDetails"] },
    { name: "TransferStudent", label: "Transfer Student", icon: ArrowLeftRight, also: ["TransferredStudents"] },
    { name: "Fee", label: "Fee Management", icon: Wallet, also: ["AcademicFee", "TuitionFee", "ExamFee", "TransportFee", "HostelFee"] },
    { name: "Analytics", label: "Analytics", icon: BarChart3 },
    { name: "ActivityLog", label: "Activity Log", icon: Activity },
    { name: "Settings", label: "Settings", icon: Settings, also: ["AdminUsers", "MyProfile"] },
    { name: "MySchedules", label: "My Schedules", icon: CalendarDays, also: ["MeetingManagement", "CreateMeeting", "EditMeeting", "MeetingDetails"] },
  ] },
];

const Providers = ({ children }) => <AuthProvider><ThemeProvider>{children}</ThemeProvider></AuthProvider>;

export default function AdminApp({ onSignOut }) {
  return (
    <RnPortal portal="Admin" base="/admin" home="Dashboard" screens={ADMIN_SCREENS} sections={SECTIONS}
      Providers={Providers} paperTheme={{ light: paperTheme, dark: paperDarkTheme }} onSignOut={onSignOut} />
  );
}
