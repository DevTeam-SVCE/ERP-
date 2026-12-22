import { useState } from 'react';
import { useApp } from '../state/AppContext';
import { Button, Card, Stat } from '../components/ui';
import Head from '../components/Head';
import { departments } from '../data';

const FILTERS = ['All departments', 'Reports received', 'Needs attention'];

export default function Departments() {
  const { openModal, deptFilter } = useApp();
  const [filter, setFilter] = useState(FILTERS[0]);

  let list = departments;
  if (deptFilter !== 'All departments') list = list.filter((d) => d.short === deptFilter);
  if (filter === 'Reports received') list = list.filter((d) => d.report);
  if (filter === 'Needs attention') list = list.filter((d) => !d.report);

  const received = departments.filter((d) => d.report).length;
  const attention = departments.filter((d) => !d.report);
  const openActions = departments.reduce((s, d) => s + d.items, 0);
  const pending = departments.length - received;

  return (
    <>
      <Head title="Department Oversight" subtitle="Monitor department health through consolidated HOD reports and institutional priorities." />

      <div className="filters">
        <span className="eyebrow" style={{ marginRight: 6 }}>Department filter</span>
        {FILTERS.map((f) => (
          <button type="button" key={f} className={`filter ${filter === f ? 'on' : ''}`} onClick={() => setFilter(f)}>{f}</button>
        ))}
      </div>

      <div className="grid g4">
        <Stat label="Departments" value={String(departments.length).padStart(2, '0')} hint="Across the institution" />
        <Stat label="HOD reports received" value={`${String(received).padStart(2, '0')} / ${String(departments.length).padStart(2, '0')}`} hint={`${pending === 1 ? 'One submission is' : 'Two submissions are'} pending`} />
        <Stat label="Departments needing attention" value={String(attention.length).padStart(2, '0')} hint="CSE–AI and Mechanical Engineering" />
        <Stat label="Open review actions" value={String(openActions).padStart(2, '0')} hint="Approvals, follow ups and escalations" />
      </div>

      <Card>
        <h3>Department performance</h3>
        <div className="stack" style={{ marginTop: 14 }}>
          {list.map((d) => (
            <div className="qrow" key={d.id} style={{ padding: '14px 18px' }}>
              <div>
                <b style={{ fontSize: 14 }}>{d.name}</b>
                <small>
                  {d.short} • HOD report {d.report ? 'received' : 'pending'} • Attendance {d.attendance}% • Pass rate {d.pass}% • {d.itemsText}
                </small>
              </div>
              <Button variant={d.report ? 'ghost' : 'primary'} size="sm" onClick={() => openModal('department', { id: d.id })}>
                {d.report ? 'Open department summary' : 'Review department'}
              </Button>
            </div>
          ))}
          {list.length === 0 && <p className="muted">No departments match this filter.</p>}
        </div>
      </Card>

      <div className="banner">
        <div>
          <b style={{ fontSize: 14 }}>PRINCIPAL REVIEW QUEUE</b>
          <div className="small muted">{pending} HOD reports pending • {openActions} open actions across departments</div>
        </div>
        <Button onClick={() => setFilter('Needs attention')}>Show departments needing attention</Button>
      </div>
    </>
  );
}
