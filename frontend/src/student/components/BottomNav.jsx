import { useState } from 'react'
import { Users, FileText, CalendarDays, Loader, MoreHorizontal, X } from 'lucide-react'
import { go } from './ui.jsx'
import { modules } from './modules.js'

const items = [
  ['dashboard', 'Dashboard', Users],
  ['activity', 'Activity Log', FileText],
  ['schedule', 'Schedule', CalendarDays],
  ['attendance', 'Attendance', Loader],
]

export default function BottomNav({ page }) {
  const [open, setOpen] = useState(false)
  const isMore = !items.some(([id]) => id === page)

  return (
    <>
      {open && (
        <>
          <div className="scrim" onClick={() => setOpen(false)} />
          <div className="modules">
            <div className="modal-head">
              <strong className="eyebrow">STUDENT MODULES</strong>
              <button className="icon-btn" onClick={() => setOpen(false)} aria-label="Close"><X size={16} /></button>
            </div>
            {modules.map(({ label, path, icon: Icon }) => (
              <button key={label} className={path.split('/')[0] === page && !path.includes('/') ? 'active' : ''}
                onClick={() => { setOpen(false); go(path) }}>
                <Icon size={16} className="accent" />{label}
              </button>
            ))}
          </div>
        </>
      )}
      <nav className="bottom-nav">
        {items.map(([id, label, Icon]) => (
          <button key={id} className={page === id && !open ? 'active' : ''} onClick={() => { setOpen(false); go(id) }}>
            <Icon size={20} />{label}
          </button>
        ))}
        <button className={isMore || open ? 'active' : ''} onClick={() => setOpen(!open)} aria-expanded={open}>
          <MoreHorizontal size={22} />More
        </button>
      </nav>
    </>
  )
}
