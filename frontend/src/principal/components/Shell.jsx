// Principal portal: shared layout (src/ui/AppLayout.jsx) with the principal
// menu, search, notifications and profile.
import { BarChart3, Bell, Building2, CalendarDays, Clock, FileText, IdCard, LayoutGrid, ListChecks, ShieldAlert, UserPen, Wallet } from 'lucide-react';
import { useApp } from '../state/AppContext';
import { departments } from '../data';
import AppLayout from '../../ui/AppLayout';
import { SampleBanner } from '../../ui/components';

const NAV = [
  ['dashboard', 'Dashboard', LayoutGrid, 'Home'],
  ['activity', 'Activity Log', Clock, 'Activity'],
  ['departments', 'Department Oversight', Building2, 'Depts'],
  ['analytics', 'Institutional Analytics', BarChart3, 'Analytics'],
  ['schedules', 'Schedules', CalendarDays, 'Meetings'],
];
const MORE = [
  ['fees', 'Fee Details', Wallet],
  ['escalations', 'Escalated Requests', ShieldAlert],
  ['approvals', 'Approvals', ListChecks],
  ['reports', 'Institutional Reports', FileText],
  ['reminders', 'Reminders', Bell],
  ['more', 'All modules', LayoutGrid],
];

export default function PrincipalShell({ children }) {
  const { page, setPage, profile, notifications, openModal, markAllRead, notice } = useApp();
  const unread = notifications.filter((n) => !n.read).length;
  const item = ([id, label, icon, short]) => ({ key: id, label, short, icon, active: page === id, onSelect: () => setPage(id) });

  const find = (q) => {
    const t = q.toLowerCase();
    return [
      ...[...NAV, ...MORE].filter(([, l]) => l.toLowerCase().includes(t)).map(([id, label]) => ({ key: id, label, hint: 'Page', onSelect: () => setPage(id) })),
      ...departments.filter((d) => `${d.short} department summary`.toLowerCase().includes(t))
        .map((d) => ({ key: `dept-${d.id}`, label: `${d.short} – department summary`, hint: 'Department', onSelect: () => openModal('department', { id: d.id }) })),
    ];
  };

  return (
    <AppLayout
      portal="Principal Portal"
      onHome={() => setPage('dashboard')}
      nav={NAV.map(item)}
      more={MORE.map(item)}
      moreActive={MORE.some(([id]) => id === page)}
      search={{ placeholder: 'Search your workspace', find }}
      notifications={{
        sample: true,
        unread,
        onMarkAll: () => {
          markAllRead();
          notice('Notifications marked as read', 'All visible Principal Portal notifications have been marked as read in this prototype. The unread counter is cleared for this review flow.', 'Status: Read • Scope: All visible notifications • Updated just now', false);
        },
        items: notifications.map((n) => ({ key: n.id, title: n.title, text: n.body, when: `${n.group} · ${n.meta}`, unread: !n.read })),
      }}
      profile={{
        name: profile.name,
        sub: profile.role,
        details: [['Username', profile.empId || '–'], ['Portal', 'Principal'], ['Email', profile.email || '–']],
        items: [
          { key: 'profile', label: 'My Profile', icon: IdCard, onSelect: () => openModal('profile') },
          { key: 'edit', label: 'Edit Profile', icon: UserPen, onSelect: () => openModal('editProfile') },
        ],
      }}
      onLogout={() => openModal('logout')}
      banner={<SampleBanner>Dashboard figures, Departments, Fee Details, Escalated Requests and Approvals show live data. Schedules, Reminders, Reports, Analytics and Activity Log are still sample data.</SampleBanner>}
    >
      {children}
    </AppLayout>
  );
}
