import { Wallet, CalendarDays } from 'lucide-react'
import { Page, Tabs, Card, Table, Btn } from '../components/ui.jsx'
import { Ring } from '../components/Charts.jsx'
import { Empty, Live, fmtDate, inr, useApi } from '../live.jsx'

// GET /fees/me — the student's statement (read-only here: paying online and
// downloading receipts are not connected yet).
export default function Fees({ tab = 'summary' }) {
  const q = useApi('/fees/me')
  return (
    <Page eyebrow="FEES & PAYMENTS" title="Fees & Payments" icon={Wallet}>
      <Tabs base="fees" active={tab} tabs={[['summary', 'Fee Summary'], ['payments', 'Payments'], ['receipts', 'Receipts']]} />
      <Live q={q} what="Loading your fee statement">{(f) => <Body f={f} tab={tab} />}</Live>
    </Page>
  )
}

const statusClass = (s) => (s === 'paid' || s === 'completed' ? 'ok' : 'warn')
const Chip = ({ value }) => <span className={`status ${statusClass(value)}`}>{value}</span>

function Payments({ list, receiptsOnly }) {
  const rows = receiptsOnly ? list.filter((p) => p.receiptNumber) : list
  if (!rows.length) return <Empty>{receiptsOnly ? 'No receipts yet.' : 'No payments yet.'}</Empty>
  return (
    <Table head={['Date', 'Receipt', 'Mode', 'Amount', 'Refunded', 'Status']}
      rows={rows.map((p) => [fmtDate(p.paidOn || p.paidAt), p.receiptNumber || '–', p.mode, <b>{inr(p.amount)}</b>,
        Number(p.refunded) ? inr(p.refunded) : '–', <Chip value={p.status} />])} />
  )
}

function Body({ f, tab }) {
  const t = f.totals || {}
  const demanded = Number(t.demanded) || 0
  const paidPct = demanded ? Math.round((Number(t.paid) / demanded) * 100) : 0
  const demands = f.demands || []
  const next = demands.find((d) => Number(d.balance) > 0)

  if (tab === 'payments') return <Card><h2>Payments</h2><Payments list={f.payments || []} /></Card>
  if (tab === 'receipts') {
    return <Card><h2>Receipts</h2><Payments list={f.payments || []} receiptsOnly /><p className="muted">Receipt download is not connected yet.</p></Card>
  }
  return (
    <div className="grid split-2-1">
      <Card>
        <h2>Fee Demands</h2>
        {!demands.length ? <Empty>No fee demands have been raised for you yet.</Empty> : (
          <Table head={['Head', 'Year', 'Due date', 'Net', 'Paid', 'Balance', 'Status']}
            rows={demands.map((d) => [
              <span><b>{d.head}</b>{d.description ? <><br /><small className="muted">{d.description}</small></> : null}</span>,
              d.academicYear, fmtDate(d.dueDate), inr(d.net), inr(d.paid), <b>{inr(d.balance)}</b>,
              <span><Chip value={d.status} />{d.overdue ? <small className="accent"> overdue</small> : null}</span>,
            ])} />
        )}
        <h3>Recent Payments</h3>
        <Payments list={(f.payments || []).slice(0, 5)} />
      </Card>
      <Card>
        <h2>Summary</h2>
        <div className="analytics">
          <Ring value={paidPct} size={150} label="Paid" />
          <ul>
            <li><i className="green" />Paid<b>{inr(t.paid)}</b></li>
            <li><i className="pink" />Due<b>{inr(t.due)}</b></li>
            <li><i className="beige" />Total demanded<b>{inr(t.demanded)}</b></li>
            {Number(t.overdue) > 0 && <li><i className="pink" />Overdue<b>{inr(t.overdue)}</b></li>}
          </ul>
        </div>
        {next && (
          <div className="next-due">
            <CalendarDays className="accent" />
            <div className="grow"><b>Next Due</b><small>{next.head} – {inr(next.balance)}</small></div>
            <b className="accent">{fmtDate(next.dueDate)}</b>
          </div>
        )}
        <p className="muted">Exam fee clearance: {f.clearance?.examEligible ? 'cleared' : 'not cleared'}</p>
        <Btn className="wide" disabled title="Online payment is not connected yet">
          Pay Now (not connected yet{f.onlinePayment?.available === false ? '; online payment is off on the server' : ''})
        </Btn>
      </Card>
    </div>
  )
}
