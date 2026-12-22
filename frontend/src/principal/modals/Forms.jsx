import { useState } from 'react';
import { useApp } from '../state/AppContext';
import { Button, Field, Modal, Stat } from '../components/ui';
import { departments, INSTITUTION, reportSnapshot } from '../data';
import { reminderAt, TODAY, weekday } from '../utils';
import { sampleOnly } from "../../ui/components";

/* tiny form helper */
function useForm(initial) {
  const [v, setV] = useState(initial);
  const bind = (k) => ({ value: v[k] ?? '', onChange: (e) => setV((p) => ({ ...p, [k]: e.target.value })) });
  return [v, setV, bind];
}
const Opts = ({ list }) => list.map((o) => <option key={o}>{o}</option>);

const REMIND = ['15 minutes before', '30 minutes before', '1 hour before', '1 day before'];
const CHANNEL = ['In-app notification', 'In-app & email', 'Email only'];

/* ───────────── Schedule (add / edit) ───────────── */
export function ScheduleModal({ mode, id }) {
  const { schedules, setSchedules, closeModal, openModal, notice, toast, nextId } = useApp();
  const existing = schedules.find((s) => s.id === id);
  const [v, , bind] = useForm(existing ?? { title: '', desc: '', date: '2026-11-05', start: '10:00', end: '11:00', status: 'Scheduled', remind: '15 minutes before', channel: 'In-app notification' });
  const [err, setErr] = useState('');
  const edit = mode === 'edit';

  const save = () => {
    if (!v.title.trim() || !v.date || !v.start || !v.end) return setErr('Please fill in all required fields.');
    if (v.end <= v.start) return setErr('End time must be after start time.');
    if (edit) {
      setSchedules((l) => l.map((s) => (s.id === id ? { ...s, ...v } : s)));
      closeModal();
      toast(sampleOnly('Schedule updated'));
    } else {
      setSchedules((l) => [...l, { ...v, id: nextId('s') }]);
      notice('Schedule saved', 'The new principal schedule item has been added to the schedule list in this prototype. Its reminder preference is saved for review.', `Status: ${v.status} • Owner: Principal Office • Date: ${v.date.split('-').reverse().join('/')}`);
    }
  };

  return (
    <Modal
      title={edit ? 'Edit Schedule' : 'Add Schedule'}
      subtitle={edit ? 'Update your principal schedule and reminder preferences.' : 'Create a principal schedule item and set its reminder preferences.'}
      onClose={closeModal}
      footer={
        <>
          {edit && <Button className="left" variant="danger" onClick={() => openModal('confirmDelete', { id }, true)}>▤ Delete schedule</Button>}
          <Button variant="ghost" onClick={closeModal}>Cancel</Button>
          <Button onClick={save}>{edit ? 'Save changes' : 'Save schedule'}</Button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Title" required full><input {...bind('title')} placeholder="e.g. Governing Council Review" /></Field>
        <Field label="Description" full><textarea {...bind('desc')} /></Field>
        <Field label="Date" required hint={weekday(v.date)}><input type="date" {...bind('date')} /></Field>
        <Field label="Status"><select {...bind('status')}><Opts list={['Scheduled', 'Pending', 'Completed']} /></select></Field>
        <Field label="Start time" required><input type="time" {...bind('start')} /></Field>
        <Field label="End time" required><input type="time" {...bind('end')} /></Field>
        <Field label="Remind me"><select {...bind('remind')}><Opts list={REMIND} /></select></Field>
        <Field label="Notification channel"><select {...bind('channel')}><Opts list={CHANNEL} /></select></Field>
      </div>
      <div className="info-line ok">♧ Reminder set for {reminderAt(v.date, v.start, v.remind) || '—'}. Only you will receive this personal reminder. All times are in IST.</div>
      <p className="foot-note">Created by Dr. B. M. Satish · Principal Office{edit && ' · Last updated 02 Nov 2026'}</p>
      {err && <div className="info-line" style={{ color: 'var(--danger)' }}>{err}</div>}
    </Modal>
  );
}

/* ───────────── Meeting (add / edit / reschedule) ───────────── */
export function MeetingModal({ mode, id }) {
  const { meetings, setMeetings, closeModal, notice, toast, nextId } = useApp();
  const existing = meetings.find((m) => m.id === id);
  const [v, , bind] = useForm(existing ?? { title: '', mode: 'In-person', participants: '', agenda: '', date: '2026-11-05', start: '11:00', end: '12:00', location: '', remind: '30 minutes before', channel: 'In-app & email', status: 'Confirmed', previous: false });
  const [err, setErr] = useState('');
  const title = { add: 'Schedule Meeting', edit: 'Edit Meeting', reschedule: 'Reschedule Meeting' }[mode];

  const save = () => {
    if (!v.title.trim() || !v.date || !v.start || !v.end) return setErr('Please fill in title, date and times.');
    if (v.end <= v.start) return setErr('End time must be after start time.');
    if (mode === 'add') {
      setMeetings((l) => [...l, { ...v, id: nextId('m') }]);
      notice('Meeting scheduled', 'The meeting has been added to the upcoming list. Participants receive invitations and updates.', 'Status: Confirmed • Owner: Principal Office • Invitations queued');
    } else {
      setMeetings((l) => l.map((m) => (m.id === id ? { ...m, ...v } : m)));
      closeModal();
      toast(sampleOnly(mode === 'reschedule' ? 'Meeting rescheduled · participants notified' : 'Meeting updated'));
    }
  };

  return (
    <Modal title={title} subtitle="All times IST · Participants receive invitations and updates" onClose={closeModal} size="wide"
      footer={<><Button variant="ghost" onClick={closeModal}>Cancel</Button><Button onClick={save}>{mode === 'add' ? 'Schedule meeting' : 'Save changes'}</Button></>}>
      <div className="form-grid">
        <Field label="Meeting title" required full><input {...bind('title')} /></Field>
        <Field label="Format"><select {...bind('mode')}><Opts list={['In-person', 'Online']} /></select></Field>
        <Field label="Location / link"><input {...bind('location')} placeholder="Board Room or meeting link" /></Field>
        <Field label="Participants" full><input {...bind('participants')} /></Field>
        <Field label="Agenda" full><textarea {...bind('agenda')} /></Field>
        <Field label="Date" required hint={weekday(v.date)}><input type="date" {...bind('date')} /></Field>
        <span />
        <Field label="Start time" required><input type="time" {...bind('start')} /></Field>
        <Field label="End time" required><input type="time" {...bind('end')} /></Field>
        <Field label="Remind me"><select {...bind('remind')}><Opts list={REMIND} /></select></Field>
        <Field label="Notification channel"><select {...bind('channel')}><Opts list={CHANNEL} /></select></Field>
      </div>
      {err && <div className="info-line" style={{ color: 'var(--danger)' }}>{err}</div>}
    </Modal>
  );
}

/* ───────────── Reminder ───────────── */
export function ReminderModal() {
  const { closeModal, addReminder, notice } = useApp();
  const [v, , bind] = useForm({ title: '', desc: '', date: '2026-11-03', time: '11:30', priority: 'High', remind: '15 minutes before', channel: 'In-app notification' });
  const [err, setErr] = useState('');

  const save = () => {
    if (!v.title.trim() || !v.date || !v.time) return setErr('Please add a title, date and due time.');
    addReminder({ title: v.title, desc: v.desc || 'No additional notes', date: v.date, time: v.time, priority: v.priority });
    notice('Reminder saved', 'Your reminder has been added to the Principal reminder list in this prototype. The due date and in-app notification preference are saved for review.', `Status: ${v.date < TODAY ? 'Overdue' : 'Upcoming'} • Owner: Principal Office • Due: ${v.date.split('-').reverse().join('/')}`);
  };

  return (
    <Modal title="Add Reminder" subtitle="Create a principal-level reminder with a due date and notification preference." onClose={closeModal}
      footer={<><Button variant="ghost" onClick={closeModal}>Cancel</Button><Button onClick={save}>Save reminder</Button></>}>
      <div className="form-grid">
        <Field label="Reminder title" required full><input {...bind('title')} placeholder="e.g. Prepare governing council briefing" /></Field>
        <Field label="Preparation notes" full><textarea {...bind('desc')} placeholder="Review the agenda, finance summary and department updates before the meeting." /></Field>
        <Field label="Date" required hint={weekday(v.date)}><input type="date" {...bind('date')} /></Field>
        <Field label="Due time" required><input type="time" {...bind('time')} /></Field>
        <Field label="Priority"><select {...bind('priority')}><Opts list={['High', 'Medium', 'Low']} /></select></Field>
        <Field label="Remind me"><select {...bind('remind')}><Opts list={REMIND} /></select></Field>
        <Field label="Notification channel" full><select {...bind('channel')}><Opts list={CHANNEL} /></select></Field>
      </div>
      <div className="info-line ok">♧ Reminder notification set for {reminderAt(v.date, v.time, v.remind) || '—'}. Only the Principal Office will receive this reminder. All times are in IST.</div>
      {err && <div className="info-line" style={{ color: 'var(--danger)' }}>{err}</div>}
    </Modal>
  );
}

/* ───────────── Profile, edit profile, logout ───────────── */
export function ProfileModal() {
  const { profile, theme, setTheme, closeModal, openModal } = useApp();
  return (
    <Modal title="My Profile" onClose={closeModal} size="narrow"
      footer={<><Button className="left" variant="danger" onClick={() => openModal('logout')}>↪ Logout</Button><Button variant="ghost" onClick={() => openModal('editProfile', {}, true)}>Edit Profile</Button></>}>
      <div className="row">
        <span className="avatar" style={{ width: 52, height: 52, fontSize: 16 }}>{profile.initials}</span>
        <div><b style={{ fontSize: 17 }}>{profile.name}</b><div className="muted">{profile.role}</div></div>
      </div>
      <div className="stack small">
        {[['Employee ID', profile.empId], ['Designation', profile.role], ['Department', profile.department], ['Official email', profile.email], ['Office contact', profile.contact]].map(([k, val]) => (
          <div className="row between" key={k}><span className="muted">{k}</span><b>{val}</b></div>
        ))}
      </div>
      <p className="foot-note">For changes to your official profile details, contact the college administration office.</p>
      <div className="row between">
        <div><div className="eyebrow">SVCE ERP • Principal Portal</div><b style={{ fontSize: 13 }}>Appearance</b></div>
        <div className="switch">
          <button type="button" className={theme === 'light' ? 'on' : ''} onClick={() => setTheme('light')}>Light mode</button>
          <button type="button" className={theme === 'dark' ? 'on' : ''} onClick={() => setTheme('dark')}>Dark mode</button>
        </div>
      </div>
    </Modal>
  );
}

export function EditProfileModal() {
  const { profile, closeModal, notice } = useApp();
  const [v, , bind] = useForm({ name: profile.name, email: profile.email, contact: profile.contact });
  return (
    <Modal title="Edit Profile" subtitle="Review your details and submit any permitted contact updates." onClose={closeModal} size="narrow"
      footer={<><Button variant="ghost" onClick={closeModal}>Cancel</Button><Button onClick={() => notice('Update Request Submitted', 'Your profile update request has been sent to the college administration for verification.')}>Submit</Button></>}>
      <Field label="Display name"><input {...bind('name')} /></Field>
      <Field label="Official email"><input type="email" {...bind('email')} /></Field>
      <Field label="Office contact"><input {...bind('contact')} /></Field>
      <p className="foot-note">Official identity and designation changes require verification by the college administration.</p>
    </Modal>
  );
}

export function LogoutModal() {
  const { profile, closeModal, closeAll, setLoggedOut } = useApp();
  return (
    <Modal title="Are you sure you want to log out?" subtitle="You’ll end your current Principal Portal session. You can sign in again to continue your work." onClose={closeModal} size="narrow"
      footer={<><Button variant="ghost" onClick={closeModal}>Cancel</Button><Button onClick={() => { closeAll(); setLoggedOut(true); }}>Confirm Logout</Button></>}>
      <div className="row">
        <span className="avatar">{profile.initials}</span>
        <div><b>{profile.name}</b><div className="small muted">Principal • Institutional Administration</div></div>
      </div>
    </Modal>
  );
}

/* ───────────── Reports ───────────── */
const CATEGORIES = ['Academic performance', 'Financial summary', 'Admissions & enrolment', 'Placement outcomes', 'Faculty & workload', 'Accreditation & compliance'];

export function ReportBuilderModal() {
  const { reportDraft, setReportDraft, closeModal, openModal, notice } = useApp();
  const [v, setV, bind] = useForm(reportDraft);
  const toggle = (k) => setV((p) => ({ ...p, measures: { ...p.measures, [k]: !p.measures[k] } }));

  return (
    <Modal title="Create institutional report" subtitle="Configure scope, reporting period and measures for a principal-level report." onClose={closeModal} size="wide"
      footer={
        <>
          <Button variant="ghost" onClick={closeModal}>Cancel</Button>
          <Button variant="ghost" onClick={() => { setReportDraft(v); notice('Report draft saved', 'The report configuration is saved as a draft for further review.', 'Status: Draft • Owner: Principal Office • Not circulated'); }}>Save as draft</Button>
          <Button onClick={() => { setReportDraft(v); openModal('reportPreview', {}, true); }}>Generate preview →</Button>
        </>
      }>
      <div className="form-grid">
        <Field label="Report title" full><input {...bind('title')} /></Field>
        <Field label="Report category"><select {...bind('category')}><Opts list={CATEGORIES} /></select></Field>
        <Field label="Academic year"><select {...bind('year')}><Opts list={['2026–27', '2025–26']} /></select></Field>
        <Field label="Reporting period"><select {...bind('period')}><Opts list={['01 Nov 2026 – 30 Nov 2026', '01 Oct 2026 – 31 Oct 2026', 'Odd semester 2026–27']} /></select></Field>
        <Field label="Departments"><select {...bind('departments')}><Opts list={['All departments', ...departments.map((d) => d.short)]} /></select></Field>
        <Field label="Prepared for" full><select {...bind('prepared')}><Opts list={['Governing Council / Management', 'Academic Council', 'IQAC / Accreditation team']} /></select></Field>
      </div>
      <div className="section-title">Include measures</div>
      <div className="checks">
        {Object.entries(v.measures).map(([k, on]) => (
          <label className="check" key={k}><input type="checkbox" checked={on} onChange={() => toggle(k)} /> {k}</label>
        ))}
      </div>
      <div className="form-grid">
        <Field label="Output format"><select {...bind('format')}><Opts list={['PDF + Excel', 'PDF', 'Excel']} /></select></Field>
        <Field label="Confidentiality"><select {...bind('confidentiality')}><Opts list={['Internal – Management review', 'Confidential – Principal only', 'Shareable – Approved external']} /></select></Field>
        <Field label="Purpose / notes" full><textarea {...bind('notes')} placeholder="Add context, interpretation or specific questions for the report reviewer…" /></Field>
      </div>
      <p className="flow">Next: generate preview → verify totals and department coverage → save draft or submit for approval.</p>
    </Modal>
  );
}

export function ReportPreviewModal({ standalone }) {
  const { reportDraft, closeModal, openModal, notice, toast } = useApp();
  const avg = (ids, key) => {
    const rows = departments.filter((d) => ids.includes(d.id));
    return (rows.reduce((s, d) => s + d[key], 0) / rows.length).toFixed(1);
  };
  const offers = reportSnapshot.reduce((s, r) => s + r.offers, 0);

  return (
    <Modal title="Institutional performance report" subtitle="Review generated figures before saving or circulating." onClose={closeModal} size="wide"
      footer={
        <>
          {!standalone && <Button className="left" variant="ghost" onClick={() => openModal('reportBuilder', {}, true)}>← Back to edit</Button>}
          <Button variant="ghost" onClick={() => toast(sampleOnly('Export started: Institutional performance report (PDF)'))}>Export PDF</Button>
          <Button onClick={() => notice('Report sent for approval', 'The generated report is submitted to the Principal review queue. Verify the source figures before institutional circulation.', 'Status: Pending approval • Reviewer: Principal')}>Submit for approval</Button>
        </>
      }>
      <div className="eyebrow">NOVEMBER 2026 • AY {reportDraft.year} • {reportDraft.departments.toUpperCase()}</div>
      <div className="mstats" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
        <Stat tint label="Overall pass rate" value={`${INSTITUTION.passRate}%`} hint="↑ 3.2 pts vs previous semester" />
        <Stat tint label="Student attendance" value={`${INSTITUTION.attendance}%`} hint="Across 8 departments" />
        <Stat tint label="Placement offers" value={offers} hint="As of 22 Nov 2026" />
        <Stat tint label="Fee collection" value={`${INSTITUTION.feeCollection}%`} hint="₹4.82 Cr of ₹5.60 Cr" />
      </div>
      <div className="section-title">Department snapshot</div>
      <table className="tbl" style={{ marginTop: 0 }}>
        <thead><tr><th>Department</th><th>Pass rate</th><th>Attendance</th><th>Placements</th></tr></thead>
        <tbody>
          {reportSnapshot.map((r) => (
            <tr key={r.name}><td>{r.name}</td><td>{avg(r.depts, 'pass')}%</td><td>{avg(r.depts, 'attendance')}%</td><td>{r.offers} offers</td></tr>
          ))}
        </tbody>
      </table>
      <p className="foot-note">Illustrative prototype figures. Verify source data, reporting period and department submissions before approval.</p>
    </Modal>
  );
}

export function DataRequestModal() {
  const { closeModal, notice, toast } = useApp();
  const [v, , bind] = useForm({ title: 'Submit department-wise faculty development data', from: 'All Heads of Department', office: 'Dean – Academics', due: '2026-11-30', priority: 'High', format: 'Excel + supporting documents', info: 'Provide sanctioned strength, filled positions, vacancies, faculty qualifications and FDP participation for AY 2026–27. Attach source records and certify the figures.', notify: 'Principal; Dean – Academics' });
  const [err, setErr] = useState('');
  const send = () => {
    if (!v.title.trim() || !v.due) return setErr('Please add a request title and due date.');
    notice('Data request submitted', 'The request is assigned to the selected office. The owner can provide the requested evidence before the due date.', `Status: Awaiting department submission • Priority: ${v.priority}`);
  };
  return (
    <Modal title="Request institutional data" subtitle="Assign an owner, define what is required and track the due date." onClose={closeModal} size="wide"
      footer={<><Button variant="ghost" onClick={closeModal}>Cancel</Button><Button variant="ghost" onClick={() => { closeModal(); toast(sampleOnly('Request saved as draft')); }}>Save draft</Button><Button onClick={send}>Send request</Button></>}>
      <div className="form-grid">
        <Field label="Request title" full required><input {...bind('title')} /></Field>
        <Field label="Requested from"><select {...bind('from')}><Opts list={['All Heads of Department', 'Deans', 'Finance Office', 'Examination Cell']} /></select></Field>
        <Field label="Responsible office"><select {...bind('office')}><Opts list={['Dean – Academics', 'Dean – Engineering', 'Finance Officer', 'IQAC Coordinator']} /></select></Field>
        <Field label="Due date" required><input type="date" {...bind('due')} /></Field>
        <Field label="Priority"><select {...bind('priority')}><Opts list={['High', 'Medium', 'Low']} /></select></Field>
        <Field label="Submission format" full><select {...bind('format')}><Opts list={['Excel + supporting documents', 'Excel', 'PDF']} /></select></Field>
        <Field label="Information required" full><textarea {...bind('info')} /></Field>
        <Field label="Notify / copy" full><input {...bind('notify')} /></Field>
      </div>
      <p className="flow">Flow: request assigned → owner notified → department uploads evidence → Principal reviews and closes.</p>
      {err && <div className="info-line" style={{ color: 'var(--danger)' }}>{err}</div>}
    </Modal>
  );
}

export function ScheduleReportModal() {
  const { closeModal, notice } = useApp();
  const [v, , bind] = useForm({ pack: 'Monthly institutional performance pack', freq: 'Monthly', run: '1st working day', start: '2026-12-01', depts: 'All departments', format: 'PDF + Excel', recipients: 'Principal; Dean – Academics; Finance Officer' });
  const [opts, setOpts] = useState({ email: true, review: true });
  return (
    <Modal title="Schedule recurring report" subtitle="Automate recurring institutional reporting with accountable recipients." onClose={closeModal} size="wide"
      footer={<><Button variant="ghost" onClick={closeModal}>Cancel</Button><Button onClick={() => notice('Recurring report scheduled', 'The monthly report pack is added to the reporting calendar. Principal review remains required before distribution.', 'Next run: 01 Dec 2026 • Delivery: After approval')}>Save schedule</Button></>}>
      <div className="form-grid">
        <Field label="Report pack" full><select {...bind('pack')}><Opts list={['Monthly institutional performance pack', 'Quarterly governance pack', 'Fee & finance pack']} /></select></Field>
        <Field label="Frequency"><select {...bind('freq')}><Opts list={['Monthly', 'Quarterly', 'Weekly']} /></select></Field>
        <Field label="Run on"><select {...bind('run')}><Opts list={['1st working day', 'Last working day', 'Every Monday']} /></select></Field>
        <Field label="Start date"><input type="date" {...bind('start')} /></Field>
        <Field label="Departments"><select {...bind('depts')}><Opts list={['All departments', ...departments.map((d) => d.short)]} /></select></Field>
        <Field label="Output format"><select {...bind('format')}><Opts list={['PDF + Excel', 'PDF', 'Excel']} /></select></Field>
        <Field label="Recipients" full><input {...bind('recipients')} /></Field>
      </div>
      <div className="section-title">Delivery options</div>
      <label className="check"><input type="checkbox" checked={opts.email} onChange={() => setOpts((o) => ({ ...o, email: !o.email }))} /> Email report when approved</label>
      <label className="check"><input type="checkbox" checked={opts.review} onChange={() => setOpts((o) => ({ ...o, review: !o.review }))} /> Require Principal review before circulation</label>
      <p className="flow">Each run creates a draft → data refresh is checked → Principal approves → recipients receive the final pack.</p>
    </Modal>
  );
}

export function ShareReportModal() {
  const { closeModal, notice } = useApp();
  const [v, , bind] = useForm({ recipients: '', access: 'View only', expiry: '30 days', message: 'Please review the attached institutional report and share any corrections by the stated review date.' });
  const [email, setEmail] = useState(true);
  const [err, setErr] = useState('');
  const share = () => {
    const list = v.recipients.split(/[,;\s]+/).filter(Boolean);
    if (!list.length) return setErr('Enter at least one institutional email address.');
    if (list.some((e) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e))) return setErr('One or more email addresses look invalid.');
    notice('Sharing request prepared', 'The report sharing settings are saved. Recipients receive access only after the report is approved.', `Access: ${v.access} • Expiry: ${v.expiry}`);
  };
  return (
    <Modal title="Share approved report" subtitle="Choose recipients and access permissions for the institutional report." onClose={closeModal}
      footer={<><Button variant="ghost" onClick={closeModal}>Cancel</Button><Button onClick={share}>Share report</Button></>}>
      <Field label="Report"><input readOnly value="Institutional performance report – Nov 2026" /></Field>
      <Field label="Recipients"><input {...bind('recipients')} placeholder="Enter institutional email addresses" /></Field>
      <div className="form-grid">
        <Field label="Access level"><select {...bind('access')}><Opts list={['View only', 'Can comment']} /></select></Field>
        <Field label="Expiry"><select {...bind('expiry')}><Opts list={['7 days', '30 days', '90 days']} /></select></Field>
      </div>
      <Field label="Message"><textarea {...bind('message')} /></Field>
      <label className="check"><input type="checkbox" checked={email} onChange={() => setEmail((e) => !e)} /> Send email notification to recipients</label>
      <p className="foot-note">Sharing is available after Principal approval. External access is disabled by default.</p>
      {err && <div className="info-line" style={{ color: 'var(--danger)' }}>{err}</div>}
    </Modal>
  );
}
