import { useApp } from '../state/AppContext';
import { Button, Card, Stat } from '../components/ui';
import Head from '../components/Head';
import { deptFees, feeTrend, INSTITUTION } from '../data';

export default function Fees() {
  const { openModal } = useApp();
  const open = (id) => openModal('detail', { id });

  return (
    <>
      <Head back title="Fee Details" subtitle="Financial oversight with consolidated fee collection, dues and department comparisons." />
      <p className="small muted">FINANCE OVERVIEW &nbsp;Institutional view • Sample figures</p>

      <div className="grid g4">
        <Stat label="Total fee demand" value={INSTITUTION.totalFeeDemand} hint="Academic year 2026–27 • 8 departments" />
        <Stat label="Fees collected" value={INSTITUTION.feeCollected} hint="86.1% of demand • ₹48.2 L this month" />
        <Stat label="Collection rate" value="86.1%" hint="Target 90% • 3.9 points below target" />
        <Stat label="Outstanding dues" value={INSTITUTION.outstanding} hint="₹21.6 L overdue by more than 30 days" action={<Button size="sm" onClick={() => open('feeDues')}>Review dues</Button>} />
      </div>

      <div className="grid g-main">
        <Card>
          <div className="row between">
            <div>
              <h3>Department wise fee collection</h3>
              <p className="sub">Academic year 2026–27 • Collection performance by department</p>
            </div>
            <Button size="sm" onClick={() => open('feeCollection')}>View collection report</Button>
          </div>
          <table className="tbl">
            <thead>
              <tr><th>Department</th><th>Demand</th><th>Collected</th><th>Outstanding</th><th>Collection</th></tr>
            </thead>
            <tbody>
              {deptFees.map((d) => (
                <tr key={d.name}>
                  <td>{d.name}</td><td>{d.demand}</td><td>{d.collected}</td><td>{d.outstanding}</td><td className="strong">{d.pct}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card>
          <h3>Collection trend</h3>
          <p className="sub">Monthly receipts • August to October 2026</p>
          <div className="stack" style={{ marginTop: 12 }}>
            {feeTrend.map((t) => (
              <div className="row" key={t.label} style={{ gap: 10 }}>
                <span className="small" style={{ width: 28 }}>{t.label}</span>
                <div className="hbar" style={{ flex: 1 }}><i style={{ width: `${t.pct}%` }} /></div>
                <b className="small" style={{ width: 64, textAlign: 'right' }}>{t.value}</b>
              </div>
            ))}
          </div>
          <h4 style={{ margin: '18px 0 8px', fontSize: 14 }}>Principal review queue</h4>
          <div className="stack">
            <div className="qrow"><div><b>Fee concession approvals • 14 requests</b><small>₹8.4 L requested • 5 cases awaiting principal sign off</small></div><Button size="sm" onClick={() => open('feeApprovals')}>Review concessions</Button></div>
            <div className="qrow"><div><b>Overdue fee follow-up • 126 students</b><small>₹21.6 L overdue beyond 30 days • Review with HODs</small></div><Button size="sm" onClick={() => open('feeDues')}>Overdue follow-up</Button></div>
            <div className="qrow"><div><b>Bank settlement reconciliation • 2 batches</b><small>Settlement confirmation pending from the finance office</small></div><Button size="sm" onClick={() => open('payments')}>Reconcile batches</Button></div>
          </div>
        </Card>
      </div>

      <div className="grid g3">
        <Card>
          <h3 style={{ fontSize: 13, color: 'var(--muted)' }}>Scholarships &amp; concessions</h3>
          <div className="big-amt" style={{ margin: '6px 0' }}>₹24.6 L sanctioned</div>
          <div className="row between"><span className="small muted">312 students covered • 14 new requests under review</span><Button size="sm" onClick={() => open('scholarships')}>Scholarship register</Button></div>
        </Card>
        <Card>
          <h3 style={{ fontSize: 13, color: 'var(--muted)' }}>Payment channel mix</h3>
          <div className="big-amt" style={{ margin: '6px 0' }}>UPI 48% • Bank 32%</div>
          <div className="row between"><span className="small muted">Card 12% • Cash 8% • Recorded receipts</span><Button size="sm" onClick={() => open('payments')}>Payment channels</Button></div>
        </Card>
        <Card>
          <h3 style={{ fontSize: 13, color: 'var(--muted)' }}>Finance controls &amp; approvals</h3>
          <div className="big-amt" style={{ margin: '6px 0' }}>5 approvals pending</div>
          <div className="row between"><span className="small muted">2 bank settlements to reconcile • 3 fee adjustments to verify</span><Button size="sm" onClick={() => open('feeApprovals')}>Finance approvals</Button></div>
        </Card>
      </div>
    </>
  );
}
