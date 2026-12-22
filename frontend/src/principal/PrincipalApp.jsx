import { useEffect } from 'react';
import './styles.css';
import { AppProvider, useApp } from './state/AppContext';
import { BottomNav, TopBar } from './components/Shell';
import ModalHost from './modals/ModalHost';
import Dashboard from './pages/Dashboard';
import ActivityLog from './pages/ActivityLog';
import Departments from './pages/Departments';
import Analytics from './pages/Analytics';
import Schedules from './pages/Schedules';
import More from './pages/More';
import Fees from './pages/Fees';
import Escalations from './pages/Escalations';
import Approvals from './pages/Approvals';
import Reports from './pages/Reports';
import Reminders from './pages/Reminders';

const PAGES = {
  dashboard: Dashboard,
  activity: ActivityLog,
  departments: Departments,
  analytics: Analytics,
  schedules: Schedules,
  more: More,
  fees: Fees,
  escalations: Escalations,
  approvals: Approvals,
  reports: Reports,
  reminders: Reminders,
};

function Portal({ onSignOut }) {
  const { page, theme, loggedOut, toastMsg } = useApp();

  // Confirmed logout in the profile popup ends the session and returns to the sign-in screen.
  useEffect(() => {
    if (loggedOut) onSignOut();
  }, [loggedOut, onSignOut]);

  const Page = PAGES[page] ?? Dashboard;
  return (
    <div className="pp" data-theme={theme}>
    <div className="app">
      <TopBar />
      <main className="page" key={page}>
        <Page />
      </main>
      <BottomNav />
      <ModalHost />
      {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
    </div>
    </div>
  );
}

export default function PrincipalApp({ onSignOut }) {
  return (
    <AppProvider>
      <Portal onSignOut={onSignOut} />
    </AppProvider>
  );
}
