import { Bed, Download, Printer } from 'lucide-react'
import { Page, Tabs, Card, Btn, LinkBtn, Table, useApp } from '../components/ui.jsx'
import { subjects } from '../data.js'

export default function Exams({ tab = 'hall-ticket' }) {
  const { demo } = useApp()
  return (
    <Page eyebrow="EXAMINATIONS & HALL TICKET" title="Examinations & Hall Ticket" icon={Bed}>
      <Tabs base="exams" active={tab} tabs={[['overview', 'Overview'], ['registration', 'Exam Registration'], ['hall-ticket', 'Hall Ticket'], ['fees', 'Exam Fees']]} />
      {tab === 'overview' ? (
        <Card><h2>SEE (Dec 2026)</h2><p>Tentative dates: 15 - 30 Dec. Center: SVCE, Bengaluru.</p><LinkBtn to="exams/hall-ticket">View hall ticket</LinkBtn></Card>
      ) : tab === 'registration' ? (
        <Card><h2>Subjects for SEE</h2><Table head={['Code', 'Subject', 'Credits']} rows={subjects.map((s) => [s.code, s.name, s.credits])} /></Card>
      ) : tab === 'fees' ? (
        <Card><h2>Exam Fees</h2><p>₹30,000 pending, due 30 Nov 2026.</p><LinkBtn to="fees">Go to Fees & Payments</LinkBtn></Card>
      ) : (
        <>
          <div className="grid split-hall">
            <Card className="center">
              <span className="round big"><Bed size={48} /></span>
              <h2>SEE Hall Ticket</h2><h3 className="center">5th Semester</h3>
              <span className="status ok">Available</span>
            </Card>
            <Card>
              <h2>Exam Details</h2>
              <dl className="large">
                {[['Exam', 'SEE (Dec 2026)'], ['Semester', '5th Semester'], ['Center', 'SVCE, Bengaluru'], ['Hall No', 'B-204'], ['Seat No', 'SCS021']]
                  .map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
              </dl>
            </Card>
          </div>
          <div className="actions">
            <Btn className="big" onClick={() => demo('Download Hall Ticket')}>Download Hall Ticket <Download /></Btn>
            <Btn variant="outline" className="big" onClick={() => window.print()}><Printer /> Print</Btn>
          </div>
        </>
      )}
    </Page>
  )
}
