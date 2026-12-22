import { CalendarDays, ArrowRight } from 'lucide-react'
import { Page, Tabs, Card, Btn, Table, go } from '../components/ui.jsx'
import Timetable, { DAYS } from '../components/Timetable.jsx'
import { calendar } from '../data.js'
import { Empty, Live, SampleTag, useApi } from '../live.jsx'

const updates = [
  ['IA-2 schedule released', '24–29 Nov · Semester 5'], ['AI & ML Workshop', '23 Nov · Project Room 3'],
  ['SVCE Technical Fest 2026', '4–6 Dec · SVCE Main Campus'], ['Hackathon 2026', '5–6 Dec · CSE Block'],
]

const CalendarList = () => calendar.map(([title, date]) => (
  <div className="list-row" key={title}><CalendarDays size={20} className="accent" /><div><b>{title}</b><small>{date}</small></div></div>
))

// GET /student/timetable — the student's section, current academic year.
export default function Schedule({ tab = 'weekly' }) {
  const q = useApi('/student/timetable')
  const todayName = DAYS[(new Date().getDay() + 6) % 7] // Monday = 0; Sunday falls outside DAYS
  return (
    <Page eyebrow="SCHEDULE" title="Timetable & Calendar" icon={CalendarDays}>
      <Tabs base="schedule" active={tab} tabs={[['weekly', 'Weekly Timetable'], ['daily', 'Daily Classes'], ['calendar', 'Academic Calendar']]} />
      <div className="grid split-2-1">
        <Card>
          {tab === 'calendar' ? (
            <><h2>Academic Calendar<SampleTag /></h2><CalendarList /></>
          ) : (
            <Live q={q} what="Loading your timetable">{(t) => {
              const slots = t.slots || []
              if (!slots.length) return <><h2>Timetable</h2><Empty>No timetable has been published for your section{t.academicYear ? ` (${t.academicYear})` : ''} yet.</Empty></>
              if (tab === 'daily') {
                const today = slots.filter((s) => s.day === todayName).sort((a, b) => a.period - b.period)
                return (
                  <>
                    <h2>Classes on {todayName || 'Sunday'}</h2>
                    {!today.length ? <Empty>No classes today.</Empty> : (
                      <Table head={['Period', 'Subject', 'Faculty', 'Room']}
                        rows={today.map((s) => [`P${s.period}`, <span><b>{s.subjectCode}</b> {s.subject}</span>, s.faculty || '–', s.room || '–'])} />
                    )}
                  </>
                )
              }
              return <><h2 className="center">Section {t.section} · {t.academicYear}</h2><Timetable slots={slots} /></>
            }}</Live>
          )}
        </Card>
        <div className="stack">
          <Card>
            <h2>Academic Calendar<SampleTag /></h2>
            <CalendarList />
            <Btn className="wide" onClick={() => go('schedule/calendar')}>View Full Calendar</Btn>
          </Card>
          <Card>
            <h3>Recent schedule updates<SampleTag /><button className="link" onClick={() => go('events/notifications')}>All notices →</button></h3>
            {updates.map(([t, d]) => (
              <button key={t} className="update" onClick={() => go('events')}>
                <span><b>{t}</b><small>{d}</small></span><ArrowRight size={15} className="accent" />
              </button>
            ))}
          </Card>
        </div>
      </div>
    </Page>
  )
}
