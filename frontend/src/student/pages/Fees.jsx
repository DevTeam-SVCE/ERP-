import { Wallet, CalendarDays } from 'lucide-react'
import { Page, Tabs, Card, Table, Status, Btn, useApp } from '../components/ui.jsx'
import { Ring } from '../components/Charts.jsx'
import { payments } from '../data.js'

export default function Fees({ tab = 'summary' }) {
  const { demo } = useApp()
  const receipt = (p) => (p.status === 'Paid'
    ? <Btn variant="soft" onClick={() => demo(`Receipt for ${p.item}`)}>Download</Btn> : '-')
  const table = (list) => (
    <Table head={['Date', 'Particulars', 'Amount', 'Status', 'Receipt']}
      rows={list.map((p) => [p.date, p.item, <b>{p.amount}</b>, <Status value={p.status} />, receipt(p)])} />
  )

  return (
    <Page eyebrow="FEES & PAYMENTS" title="Fees & Payments" icon={Wallet}>
      <Tabs base="fees" active={tab} tabs={[['summary', 'Fee Summary'], ['payments', 'Payments'], ['receipts', 'Receipts']]} />
      {tab === 'payments' ? <Card><h2>Payments</h2>{table(payments)}</Card>
        : tab === 'receipts' ? <Card><h2>Receipts</h2>{table(payments.filter((p) => p.status === 'Paid'))}</Card>
        : (
          <div className="grid split-2-1">
            <Card>
              <h2>Fee Overview (2026 – 27)</h2>
              <div className="fee-top">
                <dl className="fee-list">
                  {[['Tuition Fee', '₹1,20,000'], ['Lab & Other Fee', '₹40,000'], ['Exam Fee', '₹40,000'], ['Total', '₹2,00,000']]
                    .map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
                </dl>
                <div>
                  <div className="grid cols-2 tight">
                    <div className="amount paid"><b>₹1,70,000</b>Paid (85%)</div>
                    <div className="amount due"><b>₹30,000</b>Due (15%)</div>
                  </div>
                  <Btn className="wide" onClick={() => demo('Pay Now')}>Pay Now</Btn>
                </div>
              </div>
              <h3>Recent Payments</h3>
              {table(payments)}
            </Card>
            <Card>
              <h2>Payment Analytics</h2>
              <div className="analytics">
                <Ring value={85} size={150} label="Paid" />
                <ul>
                  <li><i className="green" />Paid Amount<b>₹1,70,000</b></li>
                  <li><i className="pink" />Due Amount<b>₹30,000</b></li>
                  <li><i className="beige" />Total Fees<b>₹2,00,000</b></li>
                </ul>
              </div>
              <div className="next-due">
                <CalendarDays className="accent" />
                <div className="grow"><b>Next Due</b><small>Exam Fee – ₹30,000</small></div>
                <b className="accent">30 Nov 2026</b>
              </div>
            </Card>
          </div>
        )}
    </Page>
  )
}
