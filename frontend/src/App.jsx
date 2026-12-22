import { Suspense, lazy } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { AppProvider, useApp } from "./store";
import { useTheme } from "./theme";
import { homeFor, login as serverLogin } from "./accounts";
import ChangePasswordPage from "./ChangePasswordPage";
import { LoadingState } from "./ui/components";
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
const AdminHome = lazy(() => import("./home/AdminHome"));
const HodHome = lazy(() => import("./home/HodHome"));

function LoginRoute() {
  const { role, login, session } = useApp();
  const nav = useNavigate();
  if (role) return <Navigate to={homeFor(role)} replace />;

  // POST /api/auth/login. The portal opened and the roles come from the server.
  const handleLogin = async ({ portal, username, password }) => {
    const { user, role: r } = await serverLogin({ portal, identifier: username, password });
    login(user, r, portal);
    nav(user.mustChangePassword ? "/change-password" : homeFor(r), { replace: true });
  };
  return <LoginPage onLogin={handleLogin} notice={session.ended ? "Your session has ended. Please log in again." : ""} />;
}

// Waits for the session restore, then keeps a user whose password must be
// changed on the change-password screen (the server refuses everything else).
function AuthGate({ children }) {
  const { session, user, role, logout, refreshUser } = useApp();
  const { pathname } = useLocation();
  const nav = useNavigate();
  if (!session.ready) {
    return <div style={{ display: "grid", placeItems: "center", minHeight: "100vh" }}><LoadingState /></div>;
  }
  if (user?.mustChangePassword) {
    if (pathname !== "/change-password") return <Navigate to="/change-password" replace />;
    return (
      <Scoped>
        <ChangePasswordPage
          onDone={async () => { const u = await refreshUser(); nav(u.mustChangePassword ? "/change-password" : homeFor(role), { replace: true }); }}
          onLogout={async () => { await logout(); nav("/login", { replace: true }); }}
        />
      </Scoped>
    );
  }
  if (pathname === "/change-password") return <Navigate to={role ? homeFor(role) : "/login"} replace />;
  return children;
}

// Wrapper that scopes the CR / Lab / Login styles (see scope-css.js).
const Scoped = ({ children }) => <div className="erp">{children}</div>;

// MD, Dean, Student, Principal, Admin and HOD render without the .erp wrapper (their styles are scoped their own way).
function ExternalPortal({ need, Portal }) {
  const { role, logout } = useApp();
  const nav = useNavigate();
  if (role !== need) return <Navigate to={role ? homeFor(role) : "/login"} replace />;
  return (
    <Suspense fallback={null}>
      <Portal onSignOut={async () => { await logout(); nav("/logged-out", { replace: true }); }} />
    </Suspense>
  );
}

export default function App() {
  useTheme(); // applies saved light/dark theme on every page
  return (
    <AppProvider>
      <AuthGate>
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

        {/* Admin and HOD: home page only until their screens move over (phase 3) */}
        <Route path="/admin/*" element={<ExternalPortal need="admin" Portal={AdminHome} />} />
        <Route path="/hod/*" element={<ExternalPortal need="hod" Portal={HodHome} />} />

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
        <Route path="/change-password" element={null} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </AuthGate>
    </AppProvider>
  );
}
