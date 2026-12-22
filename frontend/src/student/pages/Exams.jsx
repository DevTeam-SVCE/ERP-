import { ClipboardCheck, Download, Printer } from 'lucide-react'
import { Page, Tabs, Card, Btn, LinkBtn, Table, useApp } from '../components/ui.jsx'
import { Empty, Live, SampleTag, pct, useApi } from '../live.jsx'

// Overview and Exam Registration: GET /student/eligibility (exam_feed).
// Hall ticket and exam fee details have no endpoint yet and stay sample data.
export default function Exams({ tab = 'overview' }) {
  const { demo } = useApp()
  const q = useApi('/student/eligibility')
  return (
    <Page eyebrow="EXAMINATIONS & HALL TICKET" title="Examinations & Hall Ticket" icon={ClipboardCheck}>
      <Tabs base="exams" active={tab} tabs={[['overview', 'Overview'], ['registration', 'Exam Registration'], ['hall-ticket', 'Hall Ticket'], ['fees', 'Exam Fees']]} />
      {tab === 'overview' ? (
        <Live q={q} what="Loading eligibility">
          {(e) => (
            <Card>
              <h2>Exam eligibility • AY {e.academicYear}</h2>
              <p><span className={`status ${e.isEligible ? 'ok' : 'warn'}`}>{e.result}</span></p>
              <p className="muted">You need at least {e.minCie} / {e.cieOutOf} CIE and {e.minAttendance}% attendance in every subject ({e.condonationMin}% with condonation).</p>
              {e.reasons?.length ? <ul>{e.reasons.map((r) => <li key={r}>{r}</li>)}</ul> : null}
            </Card>
          )}
        </Live>
      ) : tab === 'registration' ? (
        <Live q={q} what="Loading subjects">
          {(e) => (
            <Card>
              <h2>Subjects for SEE</h2>
              {!e.subjects?.length ? <Empty>No subjects yet.</Empty> : (
                <Table head={['Code', 'CIE approved', 'CIE', 'Attendance', 'Attendance status']} rows={e.subjects.map((s) => [
                  s.subjectCode, s.iaApproved ? 'Yes' : 'Not yet', s.cie ?? '–', pct(s.attendancePercent), s.attendanceStatus,
                ])} />
              )}
            </Card>
          )}
        </Live>
      ) : tab === 'fees' ? (
        <Card><h2>Exam Fees<SampleTag /></h2><p className="muted">Exam fee details are not connected yet. Your fee dues are on Fees & Payments.</p><LinkBtn to="fees">Go to Fees & Payments</LinkBtn></Card>
      ) : (
        <>
          <div className="grid split-hall">
            <Card className="center">
              <span className="round big"><ClipboardCheck size={48} /></span>
              <h2>SEE Hall Ticket<SampleTag /></h2>
              <p className="muted">Hall tickets are not connected to the backend yet. These details are examples.</p>
            </Card>
            <Card>
              <h2>Exam Details<SampleTag /></h2>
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
