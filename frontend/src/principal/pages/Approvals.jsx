import { useState } from 'react';
import { useApp } from '../state/AppContext';
import { Button, Card, Chip, Stat } from '../components/ui';
import Head from '../components/Head';
import { approvalFilters, reviewDesk } from '../data';

const pad = (n) => String(n).padStart(2, '0');

export default function Approvals() {
  const { approvals, decisions, openModal, approvedCount, returnedCount } = useApp();
  const [filter, setFilter] = useState(approvalFilters[0]);

  const pending = approvals.filter((a) => a.status === 'pending');
  const countFor = (f) =>
    f === 'All requests' ? pending.length : f === 'High priority' ? pending.filter((a) => a.priority === 'High').length : pending.filter((a) => a.category === f).length;
  const shown = pending.filter((a) => (filter === 'All requests' ? true : filter === 'High priority' ? a.priority === 'High' : a.category === filter));

  return (
    <>
      <Head back title="Institutional Approvals" subtitle="Review requests requiring principal-level authorization and maintain decision records." />

      <div className="grid g4">
        <Stat label="Pending principal decisions" value={pad(pending.length)} hint={`${pad(countFor('High priority'))} high priority`} />
        <Stat label="Approved this month" value={approvedCount} hint="Across all departments" />
        <Stat label="Returned for revision" value={pad(returnedCount)} hint="Awaiting resubmission" />
        <Stat label="Average decision time" value="1.8 days" hint="Target: under 3 days" />
      </div>

      <div className="grid g-main">
        <Card>
          <h3>Principal Decision Queue</h3>
          <p className="sub">Requests escalated for institutional-level authorization.</p>
          <div className="filters" style={{ margin: '12px 0' }}>
            {approvalFilters.map((x) => (
              <button type="button" key={x} className={`filter ${filter === x ? 'on' : ''}`} onClick={() => setFilter(x)}>
                {x} {pad(countFor(x))}
              </button>
            ))}
          </div>
          <div className="stack">
            {shown.map((a) => (
              <div className="item-card" key={a.id}>
                <div className="row between">
                  <h4>{a.title} {a.badge && <span className="muted small">{a.badge}</span>}</h4>
                  <Chip>{a.priority}</Chip>
                </div>
                <p className="small muted" style={{ margin: '3px 0 8px' }}>{a.type} • {a.dept}</p>
                <div className="row between small">
                  <span>Submitted by {a.by} • {a.date}</span>
                  <b>{a.amount}</b>
                </div>
                <div className="row between" style={{ marginTop: 12 }}>
                  <Chip tone="warn">Awaiting principal</Chip>
                  <span className="row" style={{ gap: 8 }}>
                    <Button size="sm" variant="ghost" onClick={() => openModal('budget', { item: a })}>View details</Button>
                    <Button size="sm" onClick={() => openModal('review', { id: a.id })}>Review request</Button>
                  </span>
                </div>
              </div>
            ))}
            {shown.length === 0 && <p className="muted">No pending requests in this category.</p>}
          </div>
        </Card>

        <div className="stack" style={{ gap: 16 }}>
          <Card>
            <h3>Principal Review Desk</h3>
            <p className="sub">Institution-wide checks before a final decision.</p>
            <div className="stack" style={{ marginTop: 12 }}>
              {reviewDesk.map((r) => (
                <div className="qrow" key={r.label}><b>{r.label}</b><Chip>{r.value}</Chip></div>
              ))}
            </div>
          </Card>
          <Card>
            <h3>Recent decision</h3>
            <div style={{ margin: '10px 0' }}>
              <b>{decisions[0].title}</b>
              <p className="small muted">{decisions[0].status.charAt(0) + decisions[0].status.slice(1).toLowerCase()} {decisions[0].date.replace('NOV', 'Nov')} • {decisions[0].sub}</p>
            </div>
            <div className="row">
              <Button size="sm" variant="ghost" onClick={() => openModal('budget', { item: { title: decisions[0].title, amount: decisions[0].sub.split(' • ')[0], budget: decisions[0].budget } })}>View budget breakdown</Button>
              <Button size="sm" onClick={() => openModal('register')}>Open decision register</Button>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
