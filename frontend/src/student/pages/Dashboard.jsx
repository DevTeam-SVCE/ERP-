import { Users, GraduationCap, ClipboardCheck, Plus, Download, FileCheck, CalendarPlus, BookOpen, CalendarDays, Loader, FileText, Megaphone, Bell, BarChart3, Code, ChevronRight, MapPin } from 'lucide-react'
import { Card, Btn, Bar, go, useApp } from '../components/ui.jsx'
import { SgpaChart, Ring } from '../components/Charts.jsx'
import Timetable from '../components/Timetable.jsx'
import { student, subjects, events } from '../data.js'

export default function Dashboard() {
  const { demo, assignments, submit } = useApp()
  const pending = assignments.filter((a) => a.status === 'Pending')
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening'

  const stats = [
    ['720', 'Total Students', 'in CSE', <Users size={32} className="accent" />, 'admission'],
    ['91%', 'Attendance', <span className="up">▲ +2% from last month</span>, <Ring value={91} />, 'attendance'],
    ['8.7', 'SGPA (Current Sem)', <span className="up">▲ +0.3 from last sem</span>, <GraduationCap size={32} className="accent" />, 'results'],
    [pending.length, 'Assignments Pending', 'Out of 12 assignments', <ClipboardCheck size={32} className="accent" />, 'assignments/pending'],
    ['85%', 'Fees Paid', '₹1,70,000 of ₹2,00,000', <Ring value={85} />, 'fees'],
  ]
  const actions = [
    ['Pay Fees', Plus, 'fees'], ['Download Hall Ticket', Download, 'exams/hall-ticket'],
    ['Submit Assignment', FileCheck, 'assignments/pending'], ['Register for Event', CalendarPlus, 'events'],
    ['Book Library Slot', BookOpen, 'facilities/library'],
  ]

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">DASHBOARD</p>
          <h1>{greeting}, {student.name}! 👋</h1>
          <p className="muted">Here’s what’s happening in your academic journey today.</p>
        </div>
        <p className="crumbs">{student.branch} / {student.semester} / {student.section}</p>
      </div>

      <div className="stats">
        {stats.map(([value, label, note, art, to]) => (
          <button key={label} className="card stat" onClick={() => go(to)}>
            <span><b>{value}</b><strong>{label}</strong><small>{note}</small></span>{art}
          </button>
        ))}
      </div>

      <Card className="quick">
        <strong>Quick Actions</strong>
        {actions.map(([label, Icon, to], i) => (
          <Btn key={label} variant={i === 0 ? 'primary' : 'soft'} onClick={() => go(to)}><Icon size={17} />{label}</Btn>
        ))}
      </Card>

      <div className="dash-grid">
        <Card>
          <h3><CalendarDays size={20} className="accent" />Weekly Timetable<small>Week: 23 – 28 Nov</small></h3>
          <Timetable compact />
        </Card>
        <Card>
          <h3><Loader size={20} className="accent" />Subject Attendance
            <button className="link" onClick={() => go('attendance/subjects')}>View Details</button></h3>
          {subjects.map((s) => (
            <div className="att-row" key={s.short}><b>{s.short}</b><Bar value={s.attendance} /><span>{s.attendance}%</span></div>
          ))}
        </Card>
        <Card>
          <h3><FileText size={20} className="accent" />Pending Assignments ({pending.length})
            <button className="link" onClick={() => go('assignments')}>View All</button></h3>
          {pending.length === 0 && <p className="muted">All caught up.</p>}
          {pending.map((a) => (
            <div className="list-row" key={a.title}>
              <FileText size={20} className="accent" />
              <div className="grow"><b>{a.subject} – {a.title}</b><small>Due: {a.due}, 11:59 PM</small></div>
              <Btn onClick={() => submit(a.title)}>Submit</Btn>
            </div>
          ))}
        </Card>

        <Card>
          <h3><Megaphone size={20} className="accent" />Upcoming Events
            <button className="link" onClick={() => go('schedule/calendar')}>View Calendar</button></h3>
          <div className="mini-events">
            {events.slice(0, 2).map((e) => (
              <div key={e.title}>
                <b>{e.icon === 'code' ? <Code size={18} /> : <Users size={18} />} {e.title}</b>
                <small>{e.about}</small>
                <small><CalendarDays size={13} /> {e.date}</small>
                <small><MapPin size={13} /> {e.place}</small>
                <Btn onClick={() => demo(`Register for ${e.title}`)}>Register</Btn>
              </div>
            ))}
          </div>
        </Card>
        <Card>
          <h3><Bell size={20} className="accent" />Notifications
            <button className="link" onClick={() => go('events/notifications')}>View All</button></h3>
          {[
            ['IA-2 schedule released for 5th semester.', 'Today, 11:20 AM', 'green'],
            ['PPTs & notes uploaded – DBMS (Module 4).', 'Today, 10:53 AM', 'coral'],
            ['Hackathon 2026 – Registrations are open!', 'Yesterday, 6:30 PM', 'coral'],
          ].map(([t, time, dot]) => (
            <button className="list-row plain" key={t} onClick={() => go('events/notifications')}>
              <i className={`dot ${dot}`} /><span className="grow">{t}<small>{time}</small></span><ChevronRight size={16} />
            </button>
          ))}
        </Card>
        <Card>
          <h3><BarChart3 size={20} className="accent" />Semester Performance<small>Semester: 5th</small></h3>
          <SgpaChart labels="Sem" values />
        </Card>
      </div>
    </>
  )
}
