import { useApp } from '../state/AppContext';
import { Button, Card, Chip, Icon } from '../components/ui';
import Head from '../components/Head';
import { fmtDMY, fmtShort, shortChannel } from '../utils';

const statusTone = (s) => (s === 'Completed' ? 'ok' : s === 'Pending' ? 'warn' : s === 'Cancelled' ? 'danger' : 'info');

export default function Schedules() {
  const { schedules, meetings, openModal } = useApp();
  const upcoming = meetings.filter((m) => !m.previous);
  const previous = meetings.filter((m) => m.previous);

  return (
    <>
      <Head title="Schedules" subtitle="Organise institutional priorities, principal schedules and committee meetings." />

      <Card>
        <div className="row between">
          <div>
            <h3>My Schedules</h3>
            <p className="sub">Your personal priorities and reminders for this week.</p>
          </div>
          <div className="row">
            <span className="small muted"><Icon name="calendar" size={14} /> 02–07 Nov 2026</span>
            <Button onClick={() => openModal('schedule', { mode: 'add' })}>＋ Add Schedule</Button>
          </div>
        </div>
        <div className="grid g3" style={{ marginTop: 14 }}>
          {schedules.map((s) => (
            <div className="item-card" key={s.id}>
              <div className="row between">
                <h4>{s.title}</h4>
                <Chip tone={statusTone(s.status)}>{s.status}</Chip>
              </div>
              <p className="small muted" style={{ margin: '4px 0 8px' }}>{fmtShort(s.date)} · {s.start}–{s.end}</p>
              <p className="small">{s.desc}</p>
              <div className="row between" style={{ marginTop: 12 }}>
                <span className="small muted">
                  {s.status === 'Completed' ? '✓ Completed today · Reminder cleared' : `◷ ${s.remind} · ${shortChannel(s.channel)}`}
                </span>
                <span className="row" style={{ gap: 8 }}>
                  <button type="button" className="link" onClick={() => openModal('schedule', { mode: 'edit', id: s.id })}>✎ Edit</button>
                  <button type="button" className="link" style={{ color: 'var(--danger)' }} onClick={() => openModal('confirmDelete', { id: s.id })}>⌫ Delete</button>
                </span>
              </div>
            </div>
          ))}
          {schedules.length === 0 && <p className="muted">No schedules for this week.</p>}
        </div>
      </Card>

      <Card>
        <div className="row between">
          <div>
            <h3>Meetings</h3>
            <p className="sub">Manage institutional conversations, participants and meeting reminders.</p>
          </div>
          <Button onClick={() => openModal('meeting', { mode: 'add' })}>＋ Schedule Meeting</Button>
        </div>

        <div className="row between" style={{ marginTop: 16 }}>
          <b>Upcoming meetings <Chip tone="">{upcoming.filter((m) => m.status !== 'Cancelled').length}</Chip></b>
          <span className="small muted">All times IST · Participants receive invitations and updates</span>
        </div>
        <div className="stack" style={{ marginTop: 10 }}>
          {upcoming.map((m) => <MeetingRow key={m.id} m={m} />)}
        </div>

        <div style={{ marginTop: 20 }}>
          <b>Previous meetings <Chip tone="">{previous.length}</Chip></b>
        </div>
        <div className="stack" style={{ marginTop: 10 }}>
          {previous.map((m) => <MeetingRow key={m.id} m={m} />)}
        </div>
      </Card>
    </>
  );

  function MeetingRow({ m }) {
    const cancelled = m.status === 'Cancelled';
    return (
      <div className="item-card" style={cancelled ? { opacity: 0.6 } : undefined}>
        <div className="row between" style={{ alignItems: 'flex-start' }}>
          <div className="meeting">
            <span className="mi"><Icon name="clock" size={18} /></span>
            <div>
              <div className="row" style={{ gap: 8 }}>
                <h4>{m.title}</h4>
                <Chip tone="info">{m.mode}</Chip>
                <Chip tone={statusTone(m.status)}>{m.status}</Chip>
              </div>
              <p className="small muted" style={{ margin: '4px 0' }}>{m.participants}</p>
              <p className="small"><b>Agenda:</b> {m.agenda}</p>
            </div>
          </div>
          <div className="small" style={{ textAlign: 'right' }}>
            <b>{m.date === '2026-11-02' ? `Today, ${fmtShort(m.date).slice(5, 11)}` : fmtShort(m.date).slice(0, 11)} {m.start}–{m.end}</b>
            <div className="muted">{m.mode === 'Online' ? '↗' : '◉'} {m.location}</div>
          </div>
        </div>
        <div className="row between" style={{ marginTop: 12 }}>
          <span className="small muted">{m.previous ? `✓ ${m.note}` : cancelled ? 'Meeting cancelled · Notifications queued' : `◷ ${m.remind} · ${shortChannel(m.channel)}`}</span>
          {!cancelled && (
            <span className="row" style={{ gap: 8 }}>
              <Button size="sm" variant="ghost" onClick={() => openModal('meeting', { mode: 'edit', id: m.id })}>✎ Edit</Button>
              <Button size="sm" variant="ghost" onClick={() => openModal('meeting', { mode: 'reschedule', id: m.id })}>◷ Reschedule</Button>
              {!m.previous && <Button size="sm" variant="danger" onClick={() => openModal('confirmCancel', { id: m.id })}>Cancel</Button>}
            </span>
          )}
        </div>
      </div>
    );
  }
}
