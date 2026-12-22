import { useEffect, useState } from 'react'
import './styles.css'
import Header from './components/Header.jsx'
import BottomNav from './components/BottomNav.jsx'
import { AppContext } from './components/ui.jsx'
import { assignments as initialAssignments } from './data.js'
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
import { SampleData, useApi } from './live.jsx'

const pages = {
  dashboard: Dashboard, activity: ActivityLog, schedule: Schedule, attendance: Attendance,
  admission: Admission, academics: Academics, assignments: Assignments, exams: Exams,
  results: Results, fees: Fees, events: Events, facilities: Facilities, documents: Documents,
}

// Screens that read the backend. Every other screen shows a "Sample data" banner.
const CONNECTED = new Set(['dashboard', 'attendance', 'results', 'fees', 'schedule'])

export const readRoute = () => window.location.hash.replace(/^#\//, '').split('/')

export default function StudentApp({ onSignOut }) {
  return <Portal onSignOut={onSignOut} />
}

function Portal({ onSignOut }) {
  const [[page, tab], setRoute] = useState(readRoute)
  const [dark, setDark] = useState(false)
  const [toast, setToast] = useState('')
  const [assignments, setAssignments] = useState(initialAssignments)
  // Who is logged in: GET /student/profile (name, USN, department, semester, section).
  const profile = useApi('/student/profile')

  useEffect(() => {
    const onChange = () => { setRoute(readRoute()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])


  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(''), 2500)
    return () => clearTimeout(id)
  }, [toast])

  const submit = (title) => {
    setAssignments((list) => list.map((a) => (a.title === title ? { ...a, status: 'Submitted' } : a)))
    setToast(`${title} marked as submitted (demo)`)
  }
  // Placeholder for actions that need a backend.
  const demo = (action) => setToast(`${action}: demo only, connect your backend`)

  const Current = pages[page] ?? Dashboard
  const current = pages[page] ? page : 'dashboard'

  return (
    <AppContext.Provider value={{ demo, assignments, submit, signOut: onSignOut, me: profile.data, meState: profile }}>
      <div className="sp" data-theme={dark ? 'dark' : 'light'}>
      <Header dark={dark} onToggleDark={() => setDark(!dark)} />
      <main>
        {!CONNECTED.has(current) && <SampleData note="This screen is not connected to the backend yet. Nothing here is your real data." />}
        <Current key={page} tab={tab} />
      </main>
      <BottomNav page={pages[page] ? page : 'dashboard'} />
      {toast && <div className="toast" role="status">{toast}</div>}
      </div>
    </AppContext.Provider>
  )
}
