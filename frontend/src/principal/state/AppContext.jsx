import { useTheme } from '../../theme';
import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import * as D from '../data';
import { clock12, relLabel, TODAY } from '../utils';
import { useApp as useSession } from '../../store';
import { initials } from '../../ui/components';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

let uid = 100;
const nextId = (p) => `${p}${++uid}`;

export function AppProvider({ children }) {
  const [page, setPageRaw] = useState('dashboard');
  const [modals, setModals] = useState([]);
  const [toastMsg, setToastMsg] = useState(null);
  const toastTimer = useRef();
  const [theme, , setTheme] = useTheme(); // the app-wide light / dark mode
  const [loggedOut, setLoggedOut] = useState(false);
  const [deptFilter, setDeptFilter] = useState('All departments');

  const [schedules, setSchedules] = useState(D.schedules);
  const [meetings, setMeetings] = useState(D.meetings);
  const [reminders, setReminders] = useState(D.reminders);
  const [approvals, setApprovals] = useState(D.approvals);
  const [decisions, setDecisions] = useState(D.decisions);
  const [activities, setActivities] = useState(D.activities);
  const [notifications, setNotifications] = useState(D.notifications);
  const { user } = useSession();
  // Signed-in principal from the server; fields the API does not have stay empty.
  const [profile, setProfile] = useState(() => ({
    ...D.profile,
    name: user?.name || user?.username || 'Principal',
    initials: initials(user?.name || user?.username || 'P'),
    email: user?.email || '',
    empId: user?.username || '',
    contact: '',
  }));
  const [reportDraft, setReportDraft] = useState(D.reportDefaults);
  const [approvedCount, setApprovedCount] = useState(18);
  const [returnedCount, setReturnedCount] = useState(3);

  const setPage = useCallback((p) => {
    setModals([]);
    setPageRaw(p);
    window.scrollTo({ top: 0 });
  }, []);

  const openModal = useCallback((type, props = {}, replace = false) => {
    setModals((m) => (replace ? [...m.slice(0, -1), { type, props }] : [...m, { type, props }]));
  }, []);
  const closeModal = useCallback(() => setModals((m) => m.slice(0, -1)), []);
  const closeAll = useCallback(() => setModals([]), []);

  const toast = useCallback((msg) => {
    setToastMsg(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(null), 2600);
  }, []);

  const notice = useCallback(
    (title, message, status, replace = true) => openModal('notice', { title, message, status }, replace),
    [openModal]
  );

  const logActivity = useCallback((entry) => {
    setActivities((acts) => {
      const copy = acts.map((g) => ({ ...g, items: [...g.items] }));
      copy[0].items.unshift({ time: clock12(), ...entry });
      return copy;
    });
  }, []);

  const decideRequest = useCallback(
    (id, decision) => {
      const item = approvals.find((a) => a.id === id);
      if (!item) return;
      const approved = decision === 'approved';
      setApprovals((list) => list.map((a) => (a.id === id ? { ...a, status: approved ? 'approved' : 'returned' } : a)));
      setDecisions((d) => [
        { id: nextId('d'), date: '02 NOV 2026', status: approved ? 'APPROVED' : 'RETURNED', title: item.title, sub: `${item.amount} • ${item.dept}`, budget: item.budget },
        ...d,
      ]);
      approved ? setApprovedCount((n) => n + 1) : setReturnedCount((n) => n + 1);
      logActivity({
        title: approved ? 'Approved request' : 'Returned request for revision',
        desc: `${item.title} • ${item.dept}`,
        tags: [{ label: 'Principal approval', page: 'approvals' }, { label: approved ? 'Approval' : 'Returned' }],
      });
    },
    [approvals, logActivity]
  );

  const completeReminder = useCallback((id) => {
    setReminders((list) => list.map((r) => (r.id === id ? { ...r, status: 'completed', completedAt: `02 Nov ${new Date().toTimeString().slice(0, 5)}` } : r)));
  }, []);

  const addReminder = useCallback((r) => {
    const upcoming = r.date >= TODAY;
    setReminders((list) => [...list, { ...r, id: nextId('r'), status: 'open', sub: `${relLabel(r.date)} · ${r.time}`, upcoming }]);
  }, []);

  const markAllRead = useCallback(() => setNotifications((n) => n.map((x) => ({ ...x, read: true }))), []);

  const value = useMemo(
    () => ({
      page, setPage, modals, openModal, closeModal, closeAll, toast, toastMsg, notice,
      theme, setTheme, loggedOut, setLoggedOut, deptFilter, setDeptFilter,
      schedules, setSchedules, meetings, setMeetings, reminders, setReminders, addReminder, completeReminder,
      approvals, decisions, activities, notifications, markAllRead, profile, setProfile,
      reportDraft, setReportDraft, decideRequest, approvedCount, returnedCount, logActivity,
      nextId,
    }),
    [page, setPage, modals, openModal, closeModal, closeAll, toast, toastMsg, notice, theme, loggedOut, deptFilter,
      schedules, meetings, reminders, addReminder, completeReminder, approvals, decisions, activities,
      notifications, markAllRead, profile, reportDraft, decideRequest, approvedCount, returnedCount, logActivity]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
