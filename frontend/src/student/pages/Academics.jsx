import { GraduationCap } from 'lucide-react'
import { Page, Tabs, Card, Table, LinkBtn } from '../components/ui.jsx'
import { subjects } from '../data.js'
import { Empty, Live, SampleTag, ordinal, useApi } from '../live.jsx'

const m = (v) => (v == null ? '–' : v)

// Subjects: GET /student/marks (IA, assignments, CIE per subject).
// Semester Info: GET /student/profile. Curriculum (credits, core / elective)
// has no endpoint yet and stays sample data.
export default function Academics({ tab = 'subjects' }) {
  const marks = useApi('/student/marks')
  const profile = useApi('/student/profile')
  return (
    <Page eyebrow="ACADEMICS" title="Academics" icon={GraduationCap}>
      <Tabs base="academics" active={tab} tabs={[['subjects', 'Subjects'], ['coursework', 'Coursework'], ['curriculum', 'Curriculum'], ['info', 'Semester Info']]} />
      <Card>
        {tab === 'coursework' ? (
          <><h2>Coursework</h2><p>Assignments and submissions for this semester.</p><LinkBtn to="assignments">Open assignments</LinkBtn></>
        ) : tab === 'curriculum' ? (
          <><h2>Curriculum<SampleTag /></h2>
            <p className="muted">The backend does not send subject credits or core / elective yet. These rows are examples.</p>
            <Table head={['Type', 'Subjects', 'Credits']} rows={['Core', 'Elective'].map((t) => {
              const list = subjects.filter((s) => s.type === t)
              return [t, list.map((s) => s.short).join(', '), list.reduce((n, s) => n + s.credits, 0)]
            })} /></>
        ) : tab === 'info' ? (
          <Live q={profile} what="Loading semester">
            {(p) => (
              <><h2>Semester Info</h2><Table head={['Detail', 'Value']} rows={[
                ['Program', p.program || '–'], ['Department', p.departmentName || p.department || '–'],
                ['Semester', p.semester ? `${ordinal(p.semester)} semester` : '–'], ['Section', p.section || '–'],
                ['Academic year', p.academicYear || '–'], ['Class teacher', p.classTeacher || '–'], ['Mentor', p.mentor || '–'],
              ]} /></>
            )}
          </Live>
        ) : (
          <Live q={marks} what="Loading subjects">
            {(d) => !d?.subjects?.length ? <Empty>No subjects for your section this year.</Empty> : (
              <>
                <h2>Subjects and CIE</h2>
                <p className="muted">CIE out of {d.outOf}; at least {d.minRequired} needed. Marks show once your teacher enters them.</p>
                <Table head={['Subject Code', 'Subject Name', 'IA 1', 'IA 2', 'IA 3', 'Assignments', `CIE / ${d.outOf}`, 'Status']}
                  rows={d.subjects.map((s) => [s.subjectCode, s.subject, m(s.ia1), m(s.ia2), m(s.ia3), m(s.assignmentMarks), m(s.cie),
                    <span className={`status ${s.belowMinimum ? 'warn' : s.final ? 'ok' : 'warn'}`}>{s.belowMinimum ? 'Below minimum' : s.status}</span>])} />
              </>
            )}
          </Live>
        )}
      </Card>
    </Page>
  )
}
