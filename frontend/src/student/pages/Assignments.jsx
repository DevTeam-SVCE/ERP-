import { FileText } from 'lucide-react'
import { Page, Tabs, Card, Table, Status, Btn, useApp } from '../components/ui.jsx'

export default function Assignments({ tab = 'all' }) {
  const { assignments, submit, demo } = useApp()
  const pending = assignments.filter((a) => a.status === 'Pending').length
  // The design has no overdue items, so that tab shows an empty state.
  const list = assignments.filter((a) => tab === 'all' || a.status.toLowerCase() === tab)

  return (
    <Page eyebrow="ASSIGNMENTS & COURSEWORK" title="Assignments & Coursework" icon={FileText}>
      <Tabs base="assignments" active={tab} tabs={[['all', 'All'], ['pending', `Pending (${pending})`], ['submitted', 'Submitted'], ['overdue', 'Overdue']]} />
      <Card>
        {list.length === 0 ? <p className="muted center">No {tab} assignments.</p> : (
          <Table head={['Subject', 'Title', 'Due Date', 'Status', 'Action']} rows={list.map((a) => [
            <b>{a.subject}</b>, a.title, a.due, <Status value={a.status} />,
            a.status === 'Pending'
              ? <Btn onClick={() => submit(a.title)}>Submit</Btn>
              : <Btn variant="soft" onClick={() => demo(`View ${a.title}`)}>View</Btn>,
          ])} />
        )}
      </Card>
    </Page>
  )
}
