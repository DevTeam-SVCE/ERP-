import { CalendarDays, MapPin, CalendarPlus, Users, Code, Bell, MessageSquare, Star, Landmark, ThumbsUp, Pencil } from 'lucide-react'
import { useState } from 'react'
import { Page, Tabs, Card, Btn, LinkBtn, Modal, useApp } from '../components/ui.jsx'
import { events, notifications } from '../data.js'

const icons = { star: CalendarPlus, users: Users, code: Code }
const types = [['Subject Feedback', Star], ['Facility Feedback', Landmark], ['Overall Feedback', ThumbsUp]]

export default function Events({ tab = 'events' }) {
  const { demo } = useApp()
  const [form, setForm] = useState(null) // selected feedback type
  const [registered, setRegistered] = useState([])

  const eventCard = (
    <Card>
      <h2>Upcoming Events <LinkBtn to="events">View All Events</LinkBtn></h2>
      {events.map((e) => {
        const Icon = icons[e.icon]
        const done = registered.includes(e.title)
        return (
          <div className="event" key={e.title}>
            <span className="square"><Icon /></span>
            <div className="grow">
              <b>{e.title}</b>
              <small><CalendarDays size={14} /> {e.date} &nbsp; <MapPin size={14} /> {e.place}</small>
            </div>
            <Btn disabled={done} onClick={() => setRegistered([...registered, e.title])}>{done ? 'Registered' : 'Register'}</Btn>
          </div>
        )
      })}
    </Card>
  )
  const noticeCard = (
    <Card>
      <h2>Notifications <LinkBtn to="events/notifications">View All Notifications</LinkBtn></h2>
      {notifications.map(([t, time]) => (
        <div className="event" key={t}><span className="square"><Bell /></span><div><b>{t}</b><small>{time}</small></div></div>
      ))}
    </Card>
  )
  const feedbackCard = (
    <Card>
      <h2 className="with-icon"><MessageSquare className="accent" /> Feedback</h2>
      <div className="grid cols-4">
        {types.map(([label, Icon]) => (
          <Btn key={label} variant="tile" onClick={() => setForm(label)}><Icon className="accent" />{label}</Btn>
        ))}
        <Btn onClick={() => setForm('Overall Feedback')}><Pencil />Give Feedback</Btn>
      </div>
    </Card>
  )

  return (
    <Page eyebrow="EVENTS, NOTIFICATIONS & FEEDBACK" title="Events, Notifications & Feedback" icon={CalendarDays}>
      <Tabs base="events" active={tab} tabs={[['events', 'Events'], ['notifications', 'Notifications'], ['feedback', 'Feedback']]} />
      {tab === 'notifications' ? noticeCard : tab === 'feedback' ? feedbackCard : (
        <>
          <div className="grid split-events">{eventCard}{noticeCard}</div>
          {feedbackCard}
        </>
      )}
      {form && (
        <Modal title={form} onClose={() => setForm(null)}>
          <form onSubmit={(e) => { e.preventDefault(); setForm(null); demo('Feedback') }}>
            <label>Your comments<textarea required rows="5" /></label>
            <button className="btn primary wide">Submit Feedback</button>
          </form>
        </Modal>
      )}
    </Page>
  )
}
