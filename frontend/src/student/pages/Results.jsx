import { BarChart3 } from 'lucide-react'
import { Page, Tabs, Card, Table } from '../components/ui.jsx'
import { SgpaChart } from '../components/Charts.jsx'
import { Empty, Live, SampleTag, fmtDate, useApi } from '../live.jsx'

// GET /student/results — published university results only.
export default function Results({ tab = 'results' }) {
  const q = useApi('/student/results')
  const gpa = (
    <Card>
      <h2>SGPA / CGPA<SampleTag /></h2>
      <p className="muted">The backend does not send SGPA, CGPA or subject credits yet, so they cannot be worked out here. The chart is an example.</p>
      <SgpaChart />
    </Card>
  )
  return (
    <Page eyebrow="RESULTS & ANALYTICS" title="Results & Semester Analytics" icon={BarChart3}>
      <Tabs base="results" active={tab} tabs={[['results', 'Results'], ['gpa', 'SGPA / CGPA'], ['analytics', 'Analytics']]} />
      {tab === 'results' ? (
        <div className="grid split-results">
          <Live q={q} what="Loading results">{(rows) => <ResultList rows={rows} />}</Live>
          {gpa}
        </div>
      ) : gpa}
    </Page>
  )
}

function ResultList({ rows }) {
  if (!rows?.length) return <Card><h2>Semester Results</h2><Empty>No published results yet.</Empty></Card>
  const groups = new Map()
  for (const r of rows) {
    const k = `${r.academicYear} · Semester ${r.semester ?? '–'}`
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k).push(r)
  }
  return (
    <div className="stack">
      {[...groups].map(([k, list]) => (
        <Card key={k}>
          <h2>{k}</h2>
          <Table head={['Subject', 'Exam', 'Marks', 'Grade', 'Result', 'Published']}
            rows={list.map((r) => [
              <span><b>{r.subjectCode}</b><br /><small className="muted">{r.subject}</small></span>,
              `${r.examType}${r.attempt > 1 ? ` (attempt ${r.attempt})` : ''}`,
              r.marks == null ? '–' : `${r.marks}${r.maxMarks ? ` / ${r.maxMarks}` : ''}`,
              r.grade || '–',
              <span className={`status ${r.result === 'pass' ? 'ok' : 'warn'}`}>{r.result}</span>,
              fmtDate(r.publishedAt),
            ])} />
        </Card>
      ))}
    </div>
  )
}
