import { GraduationCap } from 'lucide-react'
import { Page, Tabs, Card, Table, LinkBtn } from '../components/ui.jsx'
import { subjects } from '../data.js'

export default function Academics({ tab = 'subjects' }) {
  const total = subjects.reduce((n, s) => n + s.credits, 0)
  return (
    <Page eyebrow="ACADEMICS" title="Academics" icon={GraduationCap}>
      <Tabs base="academics" active={tab} tabs={[['subjects', 'Subjects'], ['coursework', 'Coursework'], ['curriculum', 'Curriculum'], ['info', 'Semester Info']]} />
      <Card>
        {tab === 'coursework' ? (
          <><h2>Coursework</h2><p>Assignments and submissions for this semester.</p><LinkBtn to="assignments">Open assignments</LinkBtn></>
        ) : tab === 'curriculum' ? (
          <><h2>Curriculum</h2><Table head={['Type', 'Subjects', 'Credits']} rows={['Core', 'Elective'].map((t) => {
            const list = subjects.filter((s) => s.type === t)
            return [t, list.map((s) => s.short).join(', '), list.reduce((n, s) => n + s.credits, 0)]
          })} /></>
        ) : tab === 'info' ? (
          <><h2>Semester Info</h2><Table head={['Detail', 'Value']} rows={[['Semester', '5th (Odd)'], ['Classes', '1 Aug - 30 Nov'], ['Subjects', subjects.length], ['Total credits', total]]} /></>
        ) : (
          <Table head={['Subject Code', 'Subject Name', 'Credits', 'Type']} rows={subjects.map((s) => [s.code, s.name, s.credits, s.type])} />
        )}
      </Card>
    </Page>
  )
}
