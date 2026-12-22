import { Suspense, lazy } from "react";
import { Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { AppProvider, useApp } from "./store";
import { useTheme } from "./theme";
import { authenticate, homeFor } from "./accounts";
import LoginPage from "./LoginPage";
import Shell from "./components/Shell";
import LabShell from "./lab/LabShell";
import FacShell from "./faculty/FacShell";
import { FacDashboard, FullTimetable, Schedule as FacSchedule, Workspace as FacWorkspace, WorkspaceDetail } from "./faculty/FacPages1";
import { ActivityLog, Attendance as FacAttendance, IaMarks } from "./faculty/FacPages2";
import { AssignmentDetails, AssignmentEdit, AssignmentNew, Assignments, ChangePassword, EditProfile } from "./faculty/FacPages3";
import {
  Booking, ExamAllocation, Inventory, IssueReturn, LabDashboard, LabProfile, LabSettings, Maintenance, Reports, Schedule, Software,
} from "./lab/LabPages";
import { AccountSettings, Dashboard, Help, ListPage, LoggedOut, NotificationPrefs, Profile } from "./pages";

const MdPortal = lazy(() => import("./md/MdPortal"));
const DeanPortal = lazy(() => import("./dean/DeanPortal"));
const StudentPortal = lazy(() => import("./student/StudentApp"));
const PrincipalPortal = lazy(() => import("./principal/PrincipalApp"));

function LoginRoute() {
  const { role, login } = useApp();
  const nav = useNavigate();
  if (role) return <Navigate to={homeFor(role)} replace />;

  // TODO: replace with a real API call. The server should return the user's role.
  const handleLogin = async ({ username, password }) => {
    await new Promise((r) => setTimeout(r, 300));
    const user = authenticate(username, password);
    if (!user) throw new Error("Invalid email or password.");
    login(user.role, user.email);
    nav(homeFor(user.role), { replace: true });
  };
  return <LoginPage onLogin={handleLogin} />;
}

// Wrapper that scopes the CR / Lab / Login styles (see scope-css.js).
const Scoped = ({ children }) => <div className="erp">{children}</div>;

// MD, Dean, Student and Principal portals bring their own styles, so they render without the wrapper.
function ExternalPortal({ need, Portal }) {
  const { role, logout } = useApp();
  const nav = useNavigate();
  if (role !== need) return <Navigate to={role ? homeFor(role) : "/login"} replace />;
  return (
    <Suspense fallback={null}>
      <Portal onSignOut={() => { logout(); nav("/logged-out", { replace: true }); }} />
    </Suspense>
  );
}

export default function App() {
  useTheme(); // applies saved light/dark theme on every page
  return (
    <AppProvider>
      <Routes>
        <Route path="/login" element={<Scoped><LoginRoute /></Scoped>} />
        <Route path="/logged-out" element={<Scoped><LoggedOut /></Scoped>} />

        {/* Managing Director portal */}
        <Route path="/md/*" element={<ExternalPortal need="md" Portal={MdPortal} />} />

        {/* Dean portal */}
        <Route path="/dean/*" element={<ExternalPortal need="dean" Portal={DeanPortal} />} />

        {/* Student portal (its tabs use the URL #hash) */}
        <Route path="/student/*" element={<ExternalPortal need="student" Portal={StudentPortal} />} />

        {/* Principal portal */}
        <Route path="/principal/*" element={<ExternalPortal need="principal" Portal={PrincipalPortal} />} />

        {/* Faculty portal */}
        <Route path="/faculty" element={<Scoped><FacShell /></Scoped>}>
          <Route index element={<FacDashboard />} />
          <Route path="workspace" element={<FacWorkspace />} />
          <Route path="workspace/:kind" element={<WorkspaceDetail />} />
          <Route path="schedule" element={<FacSchedule />} />
          <Route path="timetable" element={<FullTimetable />} />
          <Route path="attendance" element={<FacAttendance />} />
          <Route path="ia-marks" element={<IaMarks />} />
          <Route path="activity" element={<ActivityLog />} />
          <Route path="assignments" element={<Assignments />} />
          <Route path="assignments/new" element={<AssignmentNew />} />
          <Route path="assignments/:id" element={<AssignmentDetails />} />
          <Route path="assignments/:id/edit" element={<AssignmentEdit />} />
          <Route path="profile" element={<EditProfile />} />
          <Route path="password" element={<ChangePassword />} />
        </Route>

        {/* Lab Technician portal */}
        <Route path="/lab" element={<Scoped><LabShell /></Scoped>}>
          <Route index element={<LabDashboard />} />
          <Route path="exam" element={<ExamAllocation />} />
          <Route path="software" element={<Software />} />
          <Route path="schedule" element={<Schedule />} />
          <Route path="booking" element={<Booking />} />
          <Route path="inventory" element={<Inventory />} />
          <Route path="maintenance" element={<Maintenance />} />
          <Route path="issue-return" element={<IssueReturn />} />
          <Route path="reports" element={<Reports />} />
          <Route path="settings" element={<LabSettings />} />
          <Route path="profile" element={<LabProfile />} />
        </Route>

        {/* Class Representative portal */}
        <Route element={<Scoped><Shell /></Scoped>}>
          <Route index element={<Dashboard />} />
          <Route path="students" element={<ListPage page="students" />} />
          <Route path="collect" element={<ListPage page="collect" />} />
          <Route path="complaints" element={<ListPage page="complaints" />} />
          <Route path="teacher" element={<ListPage page="teacher" />} />
          <Route path="announcements" element={<ListPage page="announcements" />} />
          <Route path="meetings" element={<ListPage page="meetings" />} />
          <Route path="requests" element={<ListPage page="requests" />} />
          <Route path="notifications" element={<ListPage page="notifications" />} />
          <Route path="profile" element={<Profile />} />
          <Route path="settings" element={<AccountSettings />} />
          <Route path="preferences" element={<NotificationPrefs />} />
          <Route path="help" element={<Help />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppProvider>
  );
}
