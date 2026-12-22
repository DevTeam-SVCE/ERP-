import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../state/AppContext';
import { Button, Crest, Icon } from './ui';
import { departments, INSTITUTION } from '../data';

export function TopBar() {
  const { profile, notifications, openModal, markAllRead, notice, setPage, toast } = useApp();
  const [query, setQuery] = useState('');
  const [showNotif, setShowNotif] = useState(false);
  const notifRef = useRef();
  const unread = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    const onDoc = (e) => notifRef.current && !notifRef.current.contains(e.target) && setShowNotif(false);
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const index = useMemo(
    () => [
      ...[['Dashboard', 'dashboard'], ['Activity Log', 'activity'], ['Department Oversight', 'departments'], ['Institutional Analytics', 'analytics'], ['Schedules', 'schedules'], ['Fee Details', 'fees'], ['Escalated Requests', 'escalations'], ['Approvals', 'approvals'], ['Institutional Reports', 'reports'], ['Reminders', 'reminders']].map(([label, page]) => ({ label, run: () => setPage(page) })),
      ...departments.map((d) => ({ label: `${d.short} – department summary`, run: () => openModal('department', { id: d.id }) })),
    ],
    [setPage, openModal]
  );
  const results = query.trim() ? index.filter((i) => i.label.toLowerCase().includes(query.toLowerCase())).slice(0, 6) : [];

  return (
    <header className="topbar">
      <div className="brand"><Crest /> {INSTITUTION.name}</div>
      <div className="spacer" />
      <div className="seg" role="tablist" aria-label="Layout">
        <button type="button" className="on">Laptop</button>
        <button type="button" onClick={() => toast('Phone layout is planned for the next phase')}>Phone</button>
      </div>
      <div className="spacer" />
      <div className="search">
        <Icon name="search" size={14} />
        <input placeholder="Search your workspace" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search your workspace" />
        {results.length > 0 && (
          <div className="dropdown">
            {results.map((r) => (
              <button type="button" key={r.label} onClick={() => { r.run(); setQuery(''); }}>{r.label}</button>
            ))}
          </div>
        )}
      </div>
      <div ref={notifRef} style={{ position: 'relative' }}>
        <button type="button" className="icon-btn" aria-label="Notifications" onClick={() => setShowNotif((s) => !s)}>
          <Icon name="bell" />
          {unread > 0 && <span className="badge">{unread}</span>}
        </button>
        {showNotif && (
          <div className="dropdown notif">
            <div className="notif-head">
              <h4>Notifications <span className="muted small">{unread} unread</span></h4>
              <Button size="sm" variant="ghost" onClick={() => { markAllRead(); setShowNotif(false); notice('Notifications marked as read', 'All visible Principal Portal notifications have been marked as read in this prototype. The unread counter is cleared for this review flow.', 'Status: Read • Scope: All visible notifications • Updated just now', false); }}>Mark All as Read</Button>
            </div>
            {[...new Set(notifications.map((n) => n.group))].map((g) => (
              <div key={g}>
                <div className="notif-group">{g}</div>
                {notifications.filter((n) => n.group === g).map((n) => (
                  <div className="notif-item" key={n.id}>
                    <span className={`dot ${n.read ? 'read' : ''}`} />
                    <div>
                      <b>{n.title}</b>
                      <p>{n.body}</p>
                      <span className="small muted">{n.meta}</span>
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
      <button type="button" className="profile-chip" onClick={() => openModal('profile')} aria-label="Open profile">
        <span className="avatar">{profile.initials}</span>
        <span><b>{profile.name}</b><span>{profile.role}</span></span>
        <Icon name="chevron" size={14} />
      </button>
    </header>
  );
}

const NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: 'grid' },
  { id: 'activity', label: 'Activity Log', icon: 'clock' },
  { id: 'departments', label: 'Department Oversight', icon: 'building' },
  { id: 'analytics', label: 'Institutional Analytics', icon: 'chart' },
  { id: 'schedules', label: 'Schedules', icon: 'calendar' },
  { id: 'more', label: 'More', icon: 'dots' },
];
const MORE_PAGES = ['more', 'fees', 'escalations', 'approvals', 'reports', 'reminders'];

export function BottomNav() {
  const { page, setPage } = useApp();
  return (
    <nav className="nav" aria-label="Main navigation">
      {NAV.map((n) => {
        const on = n.id === page || (n.id === 'more' && MORE_PAGES.includes(page));
        return (
          <button type="button" key={n.id} className={on ? 'on' : ''} onClick={() => setPage(n.id)}>
            <span className="ic"><Icon name={n.icon} size={n.icon === 'dots' ? 22 : 20} /></span>
            {n.label}
          </button>
        );
      })}
    </nav>
  );
}
