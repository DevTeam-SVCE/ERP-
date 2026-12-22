import { useState } from 'react';
import { useApp } from '../state/AppContext';
import { Button, Card, Chip } from '../components/ui';
import Head from '../components/Head';
import { fmtDMY, relLabel, TODAY } from '../utils';

export default function Reminders() {
  const { reminders, completeReminder, openModal, notice } = useApp();
  const [filter, setFilter] = useState('all');

  const open = reminders.filter((r) => r.status === 'open');
  const upcoming = open.filter((r) => r.date >= TODAY).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const overdue = open.filter((r) => r.date < TODAY);
  const done = reminders.filter((r) => r.status === 'completed');

  const sections = [
    { key: 'upcoming', title: 'Upcoming', items: upcoming, note: upcoming[0] ? `Next due: ${upcoming[0].date === TODAY ? 'today at' : fmtDMY(upcoming[0].date) + ' at'} ${upcoming[0].time}` : '' },
    { key: 'overdue', title: 'Overdue', items: overdue, note: 'Follow up needed' },
    { key: 'completed', title: 'Completed', items: done, note: 'Recently completed' },
  ].filter((s) => filter === 'all' || filter === s.key);

  const complete = (r) => {
    completeReminder(r.id);
    notice('Reminder marked completed', 'This principal reminder is now marked as completed in the prototype. The item moves to the Completed section of the reminder workflow.', 'Status: Completed • Updated by: Dr. B. M. Satish • Reminder list refreshed', false);
  };

  return (
    <>
      <Head back title="Reminders" subtitle="Your complete department reminder list, with priorities and due dates." />

      <div className="row between">
        <div className="filters">
          {[['all', `All reminders · ${reminders.length}`], ['upcoming', `${upcoming.length} upcoming`], ['overdue', `${overdue.length} overdue`], ['completed', `${done.length} completed`]].map(([k, label]) => (
            <button type="button" key={k} className={`filter ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>{label}</button>
          ))}
          <span className="small muted">Includes all {reminders.length} dashboard reminders</span>
        </div>
        <Button onClick={() => openModal('reminder')}>＋ Add Reminder</Button>
      </div>

      {sections.map((s) => (
        <section key={s.key}>
          <div className="row" style={{ margin: '4px 0 10px' }}>
            <h3>{s.title} <Chip tone="">{s.items.length}</Chip></h3>
            <span className="small muted">{s.note}</span>
          </div>
          <div className="stack">
            {s.items.map((r) => (
              <Card key={r.id} style={{ padding: '16px 20px' }}>
                <div className="row between" style={{ alignItems: 'flex-start' }}>
                  <div>
                    <h4 style={{ fontSize: 15 }}>{r.title}</h4>
                    <p className="small muted" style={{ margin: '2px 0 6px' }}>{r.sub}</p>
                    <p className="small">{r.desc}</p>
                  </div>
                  <div style={{ textAlign: 'right' }} className="stack">
                    <span className="small">{r.status === 'completed' ? `Completed ${r.completedAt}` : `${fmtDMY(r.date)} · ${r.time}`}</span>
                    {r.status === 'open' && <Chip tone={r.date < TODAY ? 'danger' : 'warn'}>{relLabel(r.date)}</Chip>}
                    <span className="small">Priority <Chip>{r.priority}</Chip></span>
                    {r.status === 'open' ? <Button size="sm" onClick={() => complete(r)}>Mark as Completed</Button> : <Chip tone="ok">Completed</Chip>}
                  </div>
                </div>
              </Card>
            ))}
            {s.items.length === 0 && <p className="muted small">Nothing here.</p>}
          </div>
        </section>
      ))}
    </>
  );
}
