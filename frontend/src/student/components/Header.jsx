import { useEffect, useRef, useState } from 'react'
import { Search, Sun, Bell, ChevronDown } from 'lucide-react'
import logo from '../assets/logo.png'
import { notifications } from '../data.js'
import { ordinal, SampleTag } from '../live.jsx'
import { go, useApp } from './ui.jsx'
import { modules } from './modules.js'

export default function Header({ dark, onToggleDark }) {
  const { signOut, me } = useApp()
  const name = me?.name || '…'
  const [query, setQuery] = useState('')
  const [menu, setMenu] = useState(null) // 'bell' | 'user' | null
  const input = useRef(null)
  const results = query ? modules.filter((m) => m.label.toLowerCase().includes(query.toLowerCase())) : []

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); input.current.focus() }
      if (e.key === 'Escape') { setQuery(''); setMenu(null) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const open = (path) => { setMenu(null); setQuery(''); go(path) }

  return (
    <header className="header">
      <div className="brand" onClick={() => open('dashboard')}>
        <img src={logo} alt="College crest" />
        <strong>Sri Venkateshwara<br />College of Engineering</strong>
      </div>
      <div className="product"><b>Education ERP</b><span>Student Portal</span></div>

      <div className="search">
        <Search size={18} />
        <input ref={input} value={query} onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && results[0] && open(results[0].path)}
          placeholder="Search for subjects, notices, documents..." aria-label="Search" />
        <kbd>Ctrl + K</kbd>
        {query && (
          <div className="dropdown search-results">
            {results.length ? results.map((m) => <button key={m.label} onClick={() => open(m.path)}>{m.label}</button>)
              : <p className="muted">No matching module</p>}
          </div>
        )}
      </div>

      <button className={dark ? 'theme on' : 'theme'} onClick={onToggleDark} aria-label="Toggle dark mode" aria-pressed={dark}>
        <Sun size={18} /><i />
      </button>

      <div className="rel">
        <button className="icon-btn bell" onClick={() => setMenu(menu === 'bell' ? null : 'bell')} aria-label="Notifications">
          <Bell size={22} />
        </button>
        {menu === 'bell' && (
          <div className="dropdown">
            <p className="muted" style={{ padding: '6px 10px' }}>Notifications are not connected yet <SampleTag /></p>
            {notifications.map(([t, time]) => (
              <button key={t} onClick={() => open('events/notifications')}>{t}<small>{time}</small></button>
            ))}
          </div>
        )}
      </div>

      <div className="rel">
        <button className="user" onClick={() => setMenu(menu === 'user' ? null : 'user')}>
          <span className="avatar">{name.charAt(0).toUpperCase()}</span>
          <span className="who"><b>{name}</b><small>{me ? `${me.department} · ${ordinal(me.semester)} Sem` : ''}</small></span>
          <ChevronDown size={16} />
        </button>
        {menu === 'user' && (
          <div className="dropdown">
            <button onClick={() => open('admission/profile')}>My profile</button>
            <button onClick={() => open('documents')}>My documents</button>
            <button onClick={signOut}>Sign out</button>
          </div>
        )}
      </div>
    </header>
  )
}
