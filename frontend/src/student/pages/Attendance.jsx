import { useState } from 'react'
import { Loader } from 'lucide-react'
import { Page, Tabs, Card, Bar, Table } from '../components/ui.jsx'
import { TrendChart } from '../components/Charts.jsx'
import { Empty, Live, SampleTag, fmtDate, pct, useApi } from '../live.jsx'

// GET /student/attendance (per subject); ?subjectCode= adds the per-period log.
export default function Attendance({ tab = 'overview' }) {
  const q = useApi('/student/attendance')
  return (
    <Page eyebrow="ATTENDANCE" title="Attendance" icon={Loader}>
      <Tabs base="attendance" active={tab} tabs={[['overview', 'Overview'], ['subjects', 'Subject-wise'], ['trend', 'Monthly Trend']]} />
      {tab === 'trend' ? <Trend /> : (
        <Live q={q} what="Loading attendance">{(a) => <Body a={a} tab={tab} />}</Live>
      )}
    </Page>
  )
}

const Trend = () => (
  <Card><h2>Monthly Trend<SampleTag /></h2>
    <p className="muted">The backend has no month-by-month attendance yet; this chart is an example.</p>
    <TrendChart />
  </Card>
)

function Body({ a, tab }) {
  const [open, setOpen] = useState(null)
  const subjects = a.subjects || []
  const conducted = subjects.reduce((n, s) => n + (s.conducted || 0), 0)
  const attended = subjects.reduce((n, s) => n + (s.attended || 0), 0)
  const bySubject = (
    <Card>
      <h2>Subject-wise</h2>
      {!subjects.length ? <Empty>No subjects for your section yet.</Empty> : (
        <Table head={['Subject', 'Attended / Conducted', 'Attendance', '%', 'Status', '']}
          rows={subjects.map((s) => [
            <span><b>{s.subjectCode}</b><br /><small className="muted">{s.subject}</small></span>,
            `${s.attended} / ${s.conducted}`,
            <Bar value={s.percent ?? 0} />,
            <b>{s.conducted ? pct(s.percent) : '–'}</b>,
            <span>{s.status}{s.finalised ? ' · finalised' : ''}</span>,
            s.conducted ? <button type="button" className="link" onClick={() => setOpen(open === s.subjectCode ? null : s.subjectCode)}>{open === s.subjectCode ? 'Hide log' : 'Log'}</button> : '',
          ])} />
      )}
      {open && <Log code={open} />}
    </Card>
  )
  if (tab === 'subjects') return bySubject
  return (
    <>
      <div className="grid cols-3">
        <Card className="metric">Overall Attendance<b>{pct(a.overallPercent)}</b><small className="muted">{a.status} · minimum {a.minRequiredPercent}%</small></Card>
        <Card className="metric">Classes Present<b>{attended}</b></Card>
        <Card className="metric light">Classes Absent<b className="accent">{conducted - attended}</b></Card>
      </div>
      <div className="grid cols-2">{bySubject}<Trend /></div>
    </>
  )
}

function Log({ code }) {
  const q = useApi('/student/attendance', { subjectCode: code })
  return (
    <div style={{ marginTop: 12 }}>
      <Live q={q} what="Loading the log">{(d) => (
        <>
          <h3>{d.subjectCode} – {d.subject}</h3>
          {!d.log?.length ? <Empty>No periods recorded.</Empty> : (
            <Table head={['Date', 'Period', 'Status']}
              rows={d.log.map((l) => [fmtDate(l.date), l.period, <span className={`status ${l.status === 'Present' ? 'ok' : 'warn'}`}>{l.status}</span>])} />
          )}
        </>
      )}</Live>
    </div>
  )
}
