import { useApp } from '../state/AppContext';
import { Button, Card, Chip, Stat } from '../components/ui';
import Head from '../components/Head';
import { Live, fmtDate, num, useApi } from '../../api/live';

// Lab issues a HOD has not settled: GET /principal/labs/escalations.
// Requests escalated to the principal: escalatedRequests on GET /principal/dashboard.
export default function Escalations() {
  const { setPage, deptFilter } = useApp();
  const labs = useApi('/principal/labs/escalations');
  const dash = useApi('/principal/dashboard');
  const inDept = (code) => deptFilter === 'All departments' || code === deptFilter;

  return (
    <>
      <Head back title="Escalated Requests" subtitle="Requests and lab issues that have reached the principal." />

      <Live q={dash} what="Loading escalations…">
        {(d) => {
          const reqs = d.escalatedRequests || [];
          return (
            <>
              <div className="grid g4">
                <Stat label="Requests waiting on you" value={num(d.requests?.pending)} hint={`${num(d.requests?.overdue)} overdue`} />
                <Stat label="Escalated requests" value={num(reqs.length)} hint="Forwarded for a principal decision" />
                <Stat label="Open lab issues" value={num(d.labs?.openIssues)} hint="College-wide" />
                <Stat label="Lab issues beyond the HOD" value={num(d.labs?.escalationsBeyondHod)} hint="Not settled by the HOD" />
              </div>
              <Card>
                <div className="row between">
                  <div><h3>Escalated requests</h3><p className="sub">Most urgent first</p></div>
                  <Button size="sm" onClick={() => setPage('approvals')}>Open decision queue</Button>
                </div>
                <table className="tbl">
                  <thead><tr><th>Request</th><th>Requester</th><th>Section</th><th>Raised</th><th>Due</th><th>Status</th></tr></thead>
                  <tbody>
                    {reqs.map((r) => (
                      <tr key={r.requestId}>
                        <td>{r.type}{r.subject ? ` • ${r.subject}` : ''}</td><td>{r.requester}</td><td>{r.section || '—'}</td>
                        <td>{fmtDate(r.createdAt)}</td><td>{fmtDate(r.dueAt)}</td>
                        <td><Chip tone={r.overdue ? 'danger' : 'warn'}>{r.overdue ? 'Overdue' : 'Awaiting principal'}</Chip></td>
                      </tr>
                    ))}
                    {!reqs.length && <tr><td colSpan={6} className="muted">No requests escalated to you.</td></tr>}
                  </tbody>
                </table>
              </Card>
            </>
          );
        }}
      </Live>

      <Card>
        <h3>Lab issues beyond the HOD</h3>
        <Live q={labs} what="Loading lab issues…">
          {(l) => {
            const items = (l.items || []).filter((i) => inDept(i.department));
            return (
              <>
                <p className="sub">Escalated to a HOD and still open after {l.olderThanDays} days, or the department has no HOD</p>
                <table className="tbl">
                  <thead><tr><th>Issue</th><th>Lab</th><th>Department</th><th>Severity</th><th>Days with HOD</th><th>Reported</th></tr></thead>
                  <tbody>
                    {items.map((i) => (
                      <tr key={i.issueId}>
                        <td>{i.title}{i.equipment ? <small className="muted"> • {i.equipment}</small> : null}</td><td>{i.lab}</td><td>{i.department || '—'}</td>
                        <td><Chip>{i.severity}</Chip></td><td>{i.daysWithHod ?? '—'}</td><td>{fmtDate(i.reportedAt)}</td>
                      </tr>
                    ))}
                    {!items.length && <tr><td colSpan={6} className="muted">No lab issues have reached you.</td></tr>}
                  </tbody>
                </table>
              </>
            );
          }}
        </Live>
      </Card>
    </>
  );
}
