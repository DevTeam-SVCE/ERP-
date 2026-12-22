import { FileText } from 'lucide-react'
import { Page, Tabs, Card, Table } from '../components/ui.jsx'
import { Empty, Live, fmtDate, useApi } from '../live.jsx'

const today = () => new Date().toISOString().slice(0, 10)
const kind = (a) => (a.submitted || a.marks != null ? 'submitted' : a.dueDate && a.dueDate < today() ? 'overdue' : 'pending')
const LABEL = { pending: 'Pending', submitted: 'Submitted', overdue: 'Overdue' }

// GET /student/assignments. Submitting online has no endpoint yet, so the
// screen shows the status and the marks only.
export default function Assignments({ tab = 'all' }) {
  const q = useApi('/student/assignments')
  return (
    <Page eyebrow="ASSIGNMENTS & COURSEWORK" title="Assignments & Coursework" icon={FileText}>
      <Live q={q} what="Loading assignments">
        {(rows) => {
          const all = rows || []
          const n = (k) => all.filter((a) => kind(a) === k).length
          const list = all.filter((a) => tab === 'all' || kind(a) === tab)
          return (
            <>
              <Tabs base="assignments" active={tab} tabs={[['all', 'All'], ['pending', `Pending (${n('pending')})`], ['submitted', 'Submitted'], ['overdue', `Overdue (${n('overdue')})`]]} />
              <Card>
                {list.length === 0 ? <Empty>No {tab === 'all' ? '' : `${tab} `}assignments.</Empty> : (
                  <Table head={['Subject', 'Title', 'Due Date', 'Status', 'Marks']} rows={list.map((a) => [
                    <b>{a.subject}</b>,
                    <span>{a.title}{a.remarks ? <small className="muted"><br />{a.remarks}</small> : null}</span>,
                    fmtDate(a.dueDate),
                    <span className={`status ${kind(a) === 'submitted' ? 'ok' : 'warn'}`}>{LABEL[kind(a)]}</span>,
                    a.marks != null ? `${a.marks} / ${a.maxMarks}` : a.marksStatus || '–',
                  ])} />
                )}
                <p className="muted">Hand in your work to the subject teacher. Online submission is not available yet.</p>
              </Card>
            </>
          )
        }}
      </Live>
    </Page>
  )
}
