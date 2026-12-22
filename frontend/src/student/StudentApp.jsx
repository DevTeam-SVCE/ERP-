import { useEffect, useState } from 'react'
import { FileText, CalendarDays, Loader, LayoutGrid, User, Files } from 'lucide-react'
import './styles.css'
import AppLayout from '../ui/AppLayout'
import { Toast, useToast } from '../ui/components'
import { AppContext, go } from './components/ui.jsx'
import { modules } from './components/modules.js'
import { assignments as initialAssignments, notifications } from './data.js'
import Dashboard from './pages/Dashboard.jsx'
import ActivityLog from './pages/ActivityLog.jsx'
import Schedule from './pages/Schedule.jsx'
import Attendance from './pages/Attendance.jsx'
import Admission from './pages/Admission.jsx'
import Academics from './pages/Academics.jsx'
import Assignments from './pages/Assignments.jsx'
import Exams from './pages/Exams.jsx'
import Results from './pages/Results.jsx'
import Fees from './pages/Fees.jsx'
import Events from './pages/Events.jsx'
import Facilities from './pages/Facilities.jsx'
import Documents from './pages/Documents.jsx'
import { MyRequests } from '../requests/shared.jsx'
import { ordinal, SampleData, useApi } from './live.jsx'

const pages = {
  dashboard: Dashboard, activity: ActivityLog, schedule: Schedule, attendance: Attendance,
  admission: Admission, academics: Academics, assignments: Assignments, exams: Exams,
  results: Results, fees: Fees, events: Events, facilities: Facilities, documents: Documents,
  requests: function StudentRequests() { const [m, t] = useToast(2600); return <div className="st-req"><MyRequests toast={t} sub="Leave, certificates and other requests: raise one and follow it to a decision" /><Toast message={m} /></div> },
}

// Screens that read the backend. Every other screen shows a "Sample data" banner.
const CONNECTED = new Set(['dashboard', 'attendance', 'results', 'fees', 'schedule', 'academics', 'assignments', 'exams', 'admission', 'requests'])

const TABS = [
  ['dashboard', 'Dashboard', LayoutGrid],
  ['activity', 'Activity Log', FileText, 'Activity'],
  ['schedule', 'Schedule', CalendarDays],
  ['attendance', 'Attendance', Loader],
]

export const readRoute = () => window.location.hash.replace(/^#\//, '').split('/')

export default function StudentApp({ onSignOut }) {
  return <Portal onSignOut={onSignOut} />
}

function Portal({ onSignOut }) {
  const [[page, tab], setRoute] = useState(readRoute)
  const [toast, setToast] = useToast(2500)
  const [assignments, setAssignments] = useState(initialAssignments)
  // Who is logged in: GET /student/profile (name, USN, department, semester, section).
  const profile = useApi('/student/profile')
  const me = profile.data

  useEffect(() => {
    const onChange = () => { setRoute(readRoute()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])

  const submit = (title) => {
    setAssignments((list) => list.map((a) => (a.title === title ? { ...a, status: 'Submitted' } : a)))
    setToast(`${title}: online submission is not connected yet, nothing was saved`)
  }
  // Placeholder for actions that need a backend.
  const demo = (action) => setToast(`${action}: not connected to the backend yet, nothing was saved`)

  const Current = pages[page] ?? Dashboard
  const current = pages[page] ? page : 'dashboard'
  const onTab = TABS.some(([id]) => id === current)

  const nav = TABS.map(([id, label, icon, short]) => ({ key: id, label, short, icon, active: current === id, onSelect: () => go(id) }))
  const more = modules.map(({ label, path, icon }) => ({
    key: label, label, icon, active: !onTab && !path.includes('/') && path === current, onSelect: () => go(path),
  }))
  const find = (q) => {
    const t = q.toLowerCase()
    return [...TABS.map(([id, label]) => ({ label, path: id })), ...modules]
      .filter((m) => m.label.toLowerCase().includes(t))
      .map((m) => ({ key: m.label, label: m.label, hint: 'Module', onSelect: () => go(m.path) }))
  }

  return (
    <AppContext.Provider value={{ demo, assignments, submit, signOut: onSignOut, me, meState: profile }}>
      <AppLayout
        portal="Student Portal"
        onHome={() => go('dashboard')}
        nav={nav}
        more={more}
        moreActive={!onTab}
        search={{ placeholder: 'Search for subjects, notices, documents…', find }}
        notifications={{
          sample: true,
          unread: 0,
          items: notifications.map(([title, when]) => ({ key: title, title, when, unread: false, onSelect: () => go('events/notifications') })),
          footer: { label: 'Open notifications', onSelect: () => go('events/notifications') },
        }}
        profile={{
          name: me?.name || '…',
          sub: me ? `${me.department} · ${ordinal(me.semester)} Sem` : '',
          details: me ? [['USN', me.usn || 'Not assigned yet'], ['Library ID', me.libraryId], ['Department', me.department], ['Semester', ordinal(me.semester)], ['Section', me.section]] : [],
          items: [
            { key: 'profile', label: 'My profile', icon: User, onSelect: () => go('admission/profile') },
            { key: 'docs', label: 'My documents', icon: Files, onSelect: () => go('documents') },
          ],
        }}
        onLogout={onSignOut}
      >
        <div className="sp">
          <div className="sp-page">
            {!CONNECTED.has(current) && <SampleData note="This screen is not connected to the backend yet. Nothing here is your real data." />}
            <Current key={page} tab={tab} />
          </div>
        </div>
        <Toast message={toast} />
      </AppLayout>
    </AppContext.Provider>
  )
}
