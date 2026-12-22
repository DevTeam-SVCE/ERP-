import { useApp } from '../state/AppContext';
import { Button, Card, Chip, Stat } from '../components/ui';
import Head from '../components/Head';
import { decisionQueuePreview, deptEscalations, escalationActivity, escalationTrend } from '../data';

export default function Escalations() {
  const { openModal } = useApp();
  const open = (id) => openModal('detail', { id });

  return (
    <>
      <Head back title="Escalated Requests" subtitle="Resolve high-priority matters forwarded by Deans and Heads of Departments." />

      <div className="grid g4">
        <Stat label="Open escalations" value="12" hint="Across 8 academic departments" />
        <Stat label="High priority" value="4" hint="2 cases nearing response SLA" />
        <Stat label="Awaiting principal decision" value="5" hint="3 approvals • 2 policy decisions" />
        <Stat label="Resolved this month" value="18" hint="90% closed within target time" />
      </div>

      <div className="grid g-main">
        <Card>
          <div className="row between">
            <div>
              <h3>Department wise escalation overview</h3>
              <p className="sub">Current academic year • Principal oversight across all departments</p>
            </div>
            <Button size="sm" onClick={() => open('caseRegister')}>View case register</Button>
          </div>
          <table className="tbl">
            <thead><tr><th>Department</th><th>Open</th><th>High</th><th>SLA risk</th><th>Latest escalation</th></tr></thead>
            <tbody>
              {deptEscalations.map((d) => (
                <tr key={d.name}><td>{d.name}</td><td>{d.open}</td><td>{d.high}</td><td>{d.sla}</td><td>{d.latest}</td></tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card>
          <h3>Escalation trends</h3>
          <p className="sub">Cases raised over the last three months</p>
          <div className="stack" style={{ marginTop: 12 }}>
            {escalationTrend.map((t) => (
              <div className="row" key={t.label} style={{ gap: 10 }}>
                <span className="small" style={{ width: 28 }}>{t.label}</span>
                <div className="hbar" style={{ flex: 1 }}><i style={{ width: `${t.pct}%` }} /></div>
                <b className="small" style={{ width: 64, textAlign: 'right' }}>{t.cases} cases</b>
              </div>
            ))}
          </div>
          <h4 style={{ margin: '18px 0 8px', fontSize: 14 }}>Principal decision queue</h4>
          <div className="stack">
            {decisionQueuePreview.map((q) => (
              <div className="qrow" key={q.title}>
                <div><b>{q.title}</b><small>{q.sub}</small></div>
                <Chip>{q.tag}</Chip>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid g2">
        <Card>
          <h3>Recent escalation activity</h3>
          <ul className="checklist" style={{ marginTop: 10 }}>
            {escalationActivity.map((a) => <li key={a}>{a}</li>)}
          </ul>
        </Card>
        <Card>
          <h3>Response SLA monitoring</h3>
          <p className="sub">7 of 12 cases within target • 3 need follow-up • 2 overdue</p>
          <div className="row" style={{ marginTop: 14, flexWrap: 'wrap' }}>
            <Button variant="ghost" size="sm" onClick={() => open('slaReport')}>View SLA report</Button>
            <Button variant="ghost" size="sm" onClick={() => open('decisionQueue')}>Open decision queue</Button>
            <Button size="sm" onClick={() => open('highPriority')}>Review priority case</Button>
          </div>
        </Card>
      </div>
    </>
  );
}
