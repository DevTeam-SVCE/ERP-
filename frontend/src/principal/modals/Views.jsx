import { useState } from 'react';
import { useApp } from '../state/AppContext';
import { Button, Chip, Modal, Stat } from '../components/ui';
import { departments, DETAILS } from '../data';

/* Generic confirmation / result popup ("Schedule saved", "Meeting cancelled" …) */
export function NoticeModal({ title, message, status }) {
  const { closeAll } = useApp();
  return (
    <Modal title={title} onClose={closeAll} size="narrow" footer={<Button onClick={closeAll}>Done</Button>}>
      <div className="notice-ic">✓</div>
      <p>{message}</p>
      {status && <div className="notice-status">{status}</div>}
    </Modal>
  );
}

/* Generic data-driven popup used by the fee and escalation drill-downs */
export function DetailModal({ id }) {
  const { closeModal } = useApp();
  const d = DETAILS[id];
  return (
    <Modal title={d.title} subtitle={d.subtitle} onClose={closeModal} size="wide" footer={<Button variant="ghost" onClick={closeModal}>Close</Button>}>
      <div className="mstats">
        {d.stats.map((s) => <Stat key={s.label} label={s.label} value={s.value} hint={s.sub} tint />)}
      </div>
      <div className="section-title">{d.heading}</div>
      <div className="stack">
        {d.rows.map((r) => (
          <div className="mrow" key={r.title}>
            <div>
              <b>{r.title}</b>
              <small>{r.sub}</small>
              {r.note && <small>{r.note}</small>}
            </div>
            <div className="right">
              {r.amount && <span className="amt">{r.amount}</span>}
              {r.tag && <Chip>{r.tag}</Chip>}
            </div>
          </div>
        ))}
      </div>
      <p className="foot-note">{d.footnote}</p>
    </Modal>
  );
}

export function DepartmentModal({ id }) {
  const { closeModal } = useApp();
  const d = departments.find((x) => x.id === id);
  const status = !d.report ? 'Report pending' : d.items === 0 ? 'On track' : 'Report received';
  const rows = [
    { t: 'Academic performance', s: 'Semester results across the current academic year', v: `${d.pass}% pass`, tag: 'Academic' },
    { t: 'HOD report', s: d.report ? 'Latest departmental progress report submitted' : 'Latest departmental progress report awaiting submission', v: d.report ? 'Received' : 'Pending', tag: d.report ? 'Filed' : 'Pending' },
    { t: 'Priority actions', s: d.priorityDesc, v: `${d.items} item${d.items === 1 ? '' : 's'}`, tag: d.priorityTag },
    { t: 'Academic focus', s: d.focus, v: 'AY 2026–27', tag: 'In progress' },
    { t: 'Next review', s: d.next, v: 'HOD', tag: d.nextTag },
  ];
  return (
    <Modal title={d.name} subtitle={`${status} • Department performance snapshot • Academic year 2026–27`} onClose={closeModal} size="wide" footer={<Button variant="ghost" onClick={closeModal}>Close</Button>}>
      <div className="mstats">
        <Stat tint label="Students" value={d.students} hint="Enrolled students" />
        <Stat tint label="Faculty" value={d.faculty} hint="Teaching faculty" />
        <Stat tint label="Attendance" value={`${d.attendance}%`} hint="Department average" />
      </div>
      <div className="section-title">Department snapshot &amp; principal review</div>
      <div className="stack">
        {rows.map((r) => (
          <div className="mrow" key={r.t}>
            <div><b>{r.t}</b><small>{r.s}</small></div>
            <div className="right"><span className="amt">{r.v}</span><Chip>{r.tag}</Chip></div>
          </div>
        ))}
      </div>
      <p className="foot-note">Illustrative prototype data • Confirm against live HOD records Department: {d.short} • AY 2026–27</p>
    </Modal>
  );
}

export function ReviewModal({ id }) {
  const { approvals, closeModal, decideRequest, notice } = useApp();
  const [note, setNote] = useState('');
  const a = approvals.find((x) => x.id === id);

  const decide = (decision) => {
    decideRequest(id, decision);
    if (decision === 'approved') {
      notice('Approval decision recorded', 'Prototype confirmation: the request status is updated to Approved in the institutional decision register. Finance must complete concurrence and procurement must verify vendor documentation before a purchase order is released.');
    } else {
      notice('Clarification requested', 'Prototype status: Returned for revision. The submitting department must attach finance concurrence, a revised cost comparison and a signed utilisation plan before resubmitting the request to the Principal.');
    }
  };

  return (
    <Modal
      title="Review institutional request"
      subtitle={`${a.title} • ${a.dept}`}
      onClose={closeModal}
      size="wide"
      footer={
        <>
          <Button className="left" variant="ghost" onClick={closeModal}>Close</Button>
          <Button variant="ghost" onClick={() => decide('returned')}>Request changes</Button>
          <Button onClick={() => decide('approved')}>Approve request</Button>
        </>
      }
    >
      <div className="section-title">Request summary</div>
      <p><b>{a.amount} • {a.type} • {a.priority} priority</b></p>
      <p className="small">Submitted by {a.by} on {a.date}. {a.summary}</p>
      <div className="section-title">Principal checklist</div>
      <ul className="checklist">{a.checklist.map((c) => <li key={c}>{c}</li>)}</ul>
      <div className="field">
        <label>Decision note</label>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Record the approval rationale and any conditions before confirming the institutional decision." />
      </div>
    </Modal>
  );
}

export function BudgetModal({ item }) {
  const { closeModal } = useApp();
  const b = item.budget;
  return (
    <Modal title="Budget & financial impact" subtitle={b ? 'Institutional expenditure review' : item.title} onClose={closeModal} footer={<Button variant="ghost" onClick={closeModal}>Close</Button>}>
      {b ? (
        <>
          <div className="section-title">{b.heading}</div>
          <div className="big-amt">{b.total}</div>
          <div>
            {b.lines.map(([l, v]) => <div className="budget-line" key={l}><span>{l}</span><span>{v}</span></div>)}
            <div className="budget-line total"><span>Total proposed allocation</span><span>{b.total}</span></div>
          </div>
          <div className="section-title">Funding source</div>
          <ul className="checklist">{b.funding.map((f) => <li key={f}>{f}</li>)}</ul>
          {b.note && <div className="callout">{b.note}</div>}
        </>
      ) : (
        <>
          <div className="section-title">Requested amount</div>
          <div className="big-amt">{item.amount}</div>
          <div className="callout">A detailed budget breakdown has not yet been attached by the submitting department. Use “Review request” to record a decision or request changes.</div>
        </>
      )}
    </Modal>
  );
}

export function RegisterModal() {
  const { decisions, closeModal, openModal } = useApp();
  return (
    <Modal title="Institutional decision register" subtitle="Recent principal-level decisions" onClose={closeModal} footer={<Button variant="ghost" onClick={closeModal}>Close</Button>}>
      <div className="stack">
        {decisions.map((d) => (
          <div className="mrow" key={d.id}>
            <div>
              <span className="eyebrow">{d.date} • {d.status}</span>
              <b style={{ marginTop: 4 }}>{d.title}</b>
              <small>{d.sub}</small>
            </div>
            {d.budget && <Button size="sm" variant="ghost" onClick={() => openModal('budget', { item: { title: d.title, amount: d.sub.split(' • ')[0], budget: d.budget } })}>Budget</Button>}
          </div>
        ))}
      </div>
    </Modal>
  );
}

/* Small confirmation dialogs for destructive actions (delete schedule / cancel meeting) */
export function ConfirmModal({ kind, id }) {
  const { closeModal, schedules, setSchedules, meetings, setMeetings, notice } = useApp();
  if (kind === 'confirmDelete') {
    const s = schedules.find((x) => x.id === id);
    return (
      <Modal title="Delete schedule?" subtitle={s?.title} onClose={closeModal} size="narrow"
        footer={<><Button variant="ghost" onClick={closeModal}>Keep</Button><Button onClick={() => { setSchedules((l) => l.filter((x) => x.id !== id)); notice('Schedule deleted', 'The selected schedule has been removed from the Principal calendar. The change is reflected in the schedule list for this prototype.', 'Status: Deleted • Owner: Principal Office • Calendar updated'); }}>Delete</Button></>}>
        <p>This removes the item from your principal calendar.</p>
      </Modal>
    );
  }
  const m = meetings.find((x) => x.id === id);
  return (
    <Modal title="Cancel meeting?" subtitle={m?.title} onClose={closeModal} size="narrow"
      footer={<><Button variant="ghost" onClick={closeModal}>Keep meeting</Button><Button onClick={() => { setMeetings((l) => l.map((x) => (x.id === id ? { ...x, status: 'Cancelled' } : x))); notice('Meeting cancelled', 'The selected meeting has been cancelled in this prototype. The schedule item is marked for removal from the upcoming meeting list and participants would be notified.', 'Status: Cancelled • Updated by: Principal Office • Notifications queued'); }}>Cancel meeting</Button></>}>
      <p>Participants will be notified of the cancellation.</p>
    </Modal>
  );
}
