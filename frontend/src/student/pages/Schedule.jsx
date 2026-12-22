import { CalendarDays, ArrowRight } from 'lucide-react'
import { Page, Tabs, Card, Btn, Table, go } from '../components/ui.jsx'
import Timetable from '../components/Timetable.jsx'
import { calendar, days, timetable } from '../data.js'

const updates = [
  ['IA-2 schedule released', '24–29 Nov · Semester 5'], ['AI & ML Workshop', '23 Nov · Project Room 3'],
  ['SVCE Technical Fest 2026', '4–6 Dec · SVCE Main Campus'], ['Hackathon 2026', '5–6 Dec · CSE Block'],
]

const CalendarList = () => calendar.map(([title, date]) => (
  <div className="list-row" key={title}><CalendarDays size={20} className="accent" /><div><b>{title}</b><small>{date}</small></div></div>
))

export default function Schedule({ tab = 'weekly' }) {
  const today = Math.min(Math.max(new Date().getDay() - 1, 0), 4)
  return (
    <Page eyebrow="SCHEDULE" title="Timetable & Calendar" icon={CalendarDays}>
      <Tabs base="schedule" active={tab} tabs={[['weekly', 'Weekly Timetable'], ['daily', 'Daily Classes'], ['calendar', 'Academic Calendar']]} />
      <div className="grid split-2-1">
        <Card>
          {tab === 'daily' ? (
            <>
              <h2>Classes on {days[today]}</h2>
              <Table head={['Time', 'Class']} rows={timetable.map(([t, c]) => [t, c ? c[today] : 'Lunch Break'])} />
            </>
          ) : tab === 'calendar' ? (
            <><h2>Academic Calendar</h2><CalendarList /></>
          ) : (
            <><h2 className="center">Week: 23 – 28 Nov</h2><Timetable /></>
          )}
        </Card>
        <div className="stack">
          <Card>
            <h2>Academic Calendar</h2>
            <CalendarList />
            <Btn className="wide" onClick={() => go('schedule/calendar')}>View Full Calendar</Btn>
          </Card>
          <Card>
            <h3>Recent schedule updates<button className="link" onClick={() => go('events/notifications')}>All notices →</button></h3>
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
