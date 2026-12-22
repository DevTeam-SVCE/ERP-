import { Loader } from 'lucide-react'
import { Page, Tabs, Card, Bar, Table } from '../components/ui.jsx'
import { TrendChart } from '../components/Charts.jsx'
import { subjects } from '../data.js'

export default function Attendance({ tab = 'overview' }) {
  const bySubject = (
    <Card>
      <Table head={['Subject', 'Attendance', '%']}
        rows={subjects.map((s) => [<b>{s.short}</b>, <Bar value={s.attendance} />, <b>{s.attendance}%</b>])} />
    </Card>
  )
  const trend = <Card><h2>Monthly Trend</h2><TrendChart /></Card>

  return (
    <Page eyebrow="ATTENDANCE" title="Attendance" icon={Loader}>
      <Tabs base="attendance" active={tab} tabs={[['overview', 'Overview'], ['subjects', 'Subject-wise'], ['trend', 'Monthly Trend']]} />
      {tab === 'subjects' ? bySubject : tab === 'trend' ? trend : (
        <>
          <div className="grid cols-3">
            <Card className="metric">Overall Attendance<b>91%</b></Card>
            <Card className="metric">Classes Present<b>164</b></Card>
            <Card className="metric light">Classes Absent<b className="accent">16</b></Card>
          </div>
          <div className="grid cols-2">{bySubject}{trend}</div>
        </>
      )}
    </Page>
  )
}
