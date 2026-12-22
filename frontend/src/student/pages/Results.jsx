import { useState } from 'react'
import { BarChart3 } from 'lucide-react'
import { Page, Tabs, Card, Table, Modal } from '../components/ui.jsx'
import { SgpaChart } from '../components/Charts.jsx'
import { subjects } from '../data.js'

export default function Results({ tab = 'results' }) {
  const [popup, setPopup] = useState(false)
  const performance = (
    <div className="stack">
      <div className="grid cols-2 tight">
        <button className="card light gpa" onClick={() => setPopup(true)}><span><b>SGPA</b> (5th Sem)</span><strong>8.7</strong></button>
        <button className="card light gpa" onClick={() => setPopup(true)}><span><b>CGPA</b> (Upto 5th)</span><strong>8.32</strong></button>
      </div>
      <Card><h2>Performance Trend</h2><SgpaChart /></Card>
    </div>
  )

  return (
    <Page eyebrow="RESULTS & ANALYTICS" title="Results & Semester Analytics" icon={BarChart3}>
      <Tabs base="results" active={tab} tabs={[['results', 'Results'], ['gpa', 'SGPA / CGPA'], ['analytics', 'Analytics']]} />
      {tab === 'results' ? (
        <div className="grid split-results">
          <Card>
            <h2>Semester Results – 5th Sem</h2>
            <Table head={['Subject', 'Credits', 'Marks', 'Grade']} rows={subjects.map((s) => [s.name, s.credits, s.marks, s.grade])} />
          </Card>
          {performance}
        </div>
      ) : performance}
      {popup && (
        <Modal title="Academic performance" onClose={() => setPopup(false)}>{performance}</Modal>
      )}
    </Page>
  )
}
