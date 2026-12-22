import { ArrowRight } from 'lucide-react'
import { Page, Card, Bar, LinkBtn, go, useApp } from '../components/ui.jsx'
import { subjects } from '../data.js'

const log = [
  ['23 Nov 2026', [['Schedule', 'IA-2 schedule released', '24–29 Nov · 5th semester', 'schedule']]],
  ['November 2026', [
    ['Coursework', 'SE · Use Case Diagram submitted', '20 Nov · Assignment submission', 'assignments/submitted'],
    ['Coursework', 'AI · Mini Project Update submitted', '19 Nov · Assignment submission', 'assignments/submitted'],
    ['Documents', 'Marks Card (5th Sem) downloaded', '15 Nov · Student documents', 'documents'],
    ['Fees', 'Exam fee pending', '05 Nov · ₹30,000 due 30 Nov', 'fees'],
  ]],
  ['September & August 2026', [
    ['Fees', 'Lab & Other Fee paid', '15 Sep · ₹40,000', 'fees/receipts'],
    ['Fees', 'Tuition Fee (Part – 1) paid', '10 Aug · ₹1,00,000', 'fees/receipts'],
  ]],
]

export default function ActivityLog() {
  const { assignments } = useApp()
  const summary = [
    ['Attendance', '91%', '164 present · 16 absent', 'attendance'],
    ['Fees paid', '₹1,70,000', '85% of total fees', 'fees'],
    ['Assignments pending', assignments.filter((a) => a.status === 'Pending').length, 'Out of 12 assignments', 'assignments/pending'],
  ]
  return (
    <Page eyebrow="STUDENT RECORD" title="Activity Log" subtitle="Nisarga L’s attendance, payments, coursework, and schedule updates in one place.">
      <div className="grid cols-3">
        {summary.map(([label, value, note, to]) => (
          <button key={label} className="card light summary" onClick={() => go(to)}>
            <span>{label}<ArrowRight size={16} className="accent" /></span><b>{value}</b><small>{note}</small>
          </button>
        ))}
      </div>
      <div className="grid split-1-2">
        <Card>
          <h2>Attendance by subject</h2>
          <p className="muted">Share of classes attended this semester</p>
          {subjects.map((s) => (
            <div className="att-row dark-bar" key={s.short}><b>{s.short}</b><Bar value={s.attendance} /><span>{s.attendance}%</span></div>
          ))}
          <LinkBtn to="attendance">Open attendance record</LinkBtn>
        </Card>
        <Card className="light">
          <h2>Recent activity <span className="chip">Semester 5</span></h2>
          {log.map(([group, rows]) => (
            <div key={group} className="log-group">
              <p className="eyebrow muted">{group.toUpperCase()}</p>
              {rows.map(([tag, text, meta, to]) => (
                <button key={text} className="log-row" onClick={() => go(to)}>
                  <span className="tag">{tag}</span><b>{text}</b><small>{meta}</small><ArrowRight size={14} className="accent" />
                </button>
              ))}
            </div>
          ))}
        </Card>
      </div>
    </Page>
  )
}
