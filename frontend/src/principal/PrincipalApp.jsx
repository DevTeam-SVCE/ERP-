import { useEffect } from 'react';
import './styles.css';
import { AppProvider, useApp } from './state/AppContext';
import PrincipalShell from './components/Shell';
import { Toast } from '../ui/components';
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
  const { page, loggedOut, toastMsg } = useApp();

  // Confirmed logout in the profile popup ends the session and returns to the sign-in screen.
  useEffect(() => {
    if (loggedOut) onSignOut();
  }, [loggedOut, onSignOut]);

  const Page = PAGES[page] ?? Dashboard;
  return (
    <PrincipalShell>
      <div className="pp">
        <div className="page" key={page}>
          <Page />
        </div>
        <ModalHost />
      </div>
      <Toast message={toastMsg} />
    </PrincipalShell>
  );
}

export default function PrincipalApp({ onSignOut }) {
  return (
    <AppProvider>
      <Portal onSignOut={onSignOut} />
    </AppProvider>
  );
}
