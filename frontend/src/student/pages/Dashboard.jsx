import { ClipboardCheck, Plus, Download, FileCheck, CalendarPlus, BookOpen, CalendarDays, Loader, FileText, Megaphone, BarChart3, Code, Users, MapPin, ShieldCheck, Wallet } from 'lucide-react'
import { Card, Btn, Bar, Crumbs, go, useApp } from '../components/ui.jsx'
import { SgpaChart, Ring } from '../components/Charts.jsx'
import { events } from '../data.js'
import { Empty, Live, SampleTag, fmtDate, inr, pct, useApi } from '../live.jsx'

// GET /student/dashboard — one call for the home screen.
export default function Dashboard() {
  const { demo, me } = useApp()
  const q = useApi('/student/dashboard')
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good Morning' : hour < 17 ? 'Good Afternoon' : 'Good Evening'

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">DASHBOARD</p>
          <h1>{greeting}{me?.name ? `, ${me.name}` : ''}! 👋</h1>
          <p className="muted">Here’s what’s happening in your academic journey today.</p>
        </div>
        <Crumbs />
      </div>
      <Live q={q} what="Loading your dashboard">{(d) => <Body d={d} demo={demo} />}</Live>
    </>
  )
}

function Body({ d, demo }) {
  const att = d.attendance || {}
  const fees = d.fees || {}
  const stats = [
    [pct(att.overallPercent), 'Attendance', `${att.status || '–'} · minimum ${att.minRequiredPercent ?? '–'}%`,
      att.overallPercent == null ? <Loader size={32} className="accent" /> : <Ring value={Math.round(att.overallPercent)} />, 'attendance'],
    [d.pendingAssignments ?? 0, 'Assignments Pending', 'open, not yet submitted', <ClipboardCheck size={32} className="accent" />, 'assignments/pending'],
    [fees.hasDemands ? inr(fees.due) : '–', 'Fees Due',
      !fees.hasDemands ? 'No fee demands yet' : fees.cleared ? 'All paid' : `Next due ${fmtDate(fees.nextDueDate)}${Number(fees.overdue) > 0 ? ` · overdue ${inr(fees.overdue)}` : ''}`,
      <Wallet size={32} className="accent" />, 'fees'],
    [d.eligibility?.result || '–', 'Exam Eligibility', (d.eligibility?.reasons || [])[0] || 'From the exam feed', <ShieldCheck size={32} className="accent" />, 'exams'],
  ]
  const actions = [
    ['Pay Fees', Plus, 'fees'], ['Download Hall Ticket', Download, 'exams/hall-ticket'],
    ['Submit Assignment', FileCheck, 'assignments/pending'], ['Register for Event', CalendarPlus, 'events'],
    ['Book Library Slot', BookOpen, 'facilities/library'],
  ]

  return (
    <>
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
          <h3><CalendarDays size={20} className="accent" />Today’s Classes
            <button className="link" onClick={() => go('schedule')}>Weekly Timetable</button></h3>
          {!d.today?.length ? <Empty>No classes today.</Empty> : d.today.map((c) => (
            <div className="list-row" key={`${c.period}-${c.subjectCode}`}>
              <b>P{c.period}</b>
              <div className="grow"><b>{c.subject}</b><small>{[c.subjectCode, c.faculty, c.room].filter(Boolean).join(' · ')}</small></div>
              <small>{c.attendance || 'Not marked'}</small>
            </div>
          ))}
        </Card>
        <Card>
          <h3><Loader size={20} className="accent" />Subject Attendance
            <button className="link" onClick={() => go('attendance/subjects')}>View Details</button></h3>
          {!att.subjects?.length ? <Empty>No subjects for your section yet.</Empty> : att.subjects.map((s) => (
            <div className="att-row" key={s.subjectCode} title={s.subject}>
              <b>{s.subjectCode}</b><Bar value={s.percent ?? 0} /><span>{s.conducted ? pct(s.percent) : 'No classes yet'}</span>
            </div>
          ))}
        </Card>
        <Card>
          <h3><FileText size={20} className="accent" />Pending Assignments ({d.pendingAssignments ?? 0})
            <button className="link" onClick={() => go('assignments')}>View All</button></h3>
          <Empty>{d.pendingAssignments ? `${d.pendingAssignments} assignment(s) waiting for you. The Assignments screen is not connected yet.` : 'All caught up.'}</Empty>
        </Card>

        <Card>
          <h3><Megaphone size={20} className="accent" />Upcoming Events<SampleTag />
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
          <h3><Megaphone size={20} className="accent" />Announcements
            <small>{d.unreadNotifications ? `${d.unreadNotifications} unread notification(s)` : ''}</small></h3>
          {!d.announcements?.length ? <Empty>No announcements.</Empty> : d.announcements.map((a) => (
            <div className="list-row plain" key={a.id}>
              <i className="dot green" /><span className="grow">{a.title}<small>{a.scope} · {fmtDate(a.createdAt)}</small></span>
            </div>
          ))}
        </Card>
        <Card>
          <h3><BarChart3 size={20} className="accent" />Semester Performance<SampleTag /></h3>
          <SgpaChart labels="Sem" values />
        </Card>
      </div>
    </>
  )
}
