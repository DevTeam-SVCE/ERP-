import { createContext, useContext } from 'react'
import { X, Check, ArrowRight } from 'lucide-react'
import { ordinal } from '../live.jsx'

export const AppContext = createContext(null)
export const useApp = () => useContext(AppContext)

export const go = (path) => { window.location.hash = '/' + path }

export function Page({ eyebrow, title, icon: Icon, subtitle, children }) {
  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h1>{Icon && <Icon size={32} className="accent" />}{title}</h1>
          {subtitle && <p className="muted">{subtitle}</p>}
        </div>
        <Crumbs />
      </div>
      {children}
    </>
  )
}

/** Department / semester / section of the logged-in student (GET /student/profile). */
export function Crumbs() {
  const { me } = useApp()
  if (!me) return <p className="crumbs">&nbsp;</p>
  return <p className="crumbs">{me.department} / {ordinal(me.semester)} Semester / Section {me.section}</p>
}

export function Tabs({ tabs, active, base }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map(([id, label]) => (
        <button key={id} role="tab" aria-selected={active === id}
          className={active === id ? 'tab active' : 'tab'} onClick={() => go(`${base}/${id}`)}>
          {label}
        </button>
      ))}
    </div>
  )
}

export const Card = ({ className = '', children, ...rest }) => (
  <section className={`card ${className}`} {...rest}>{children}</section>
)

export const Status = ({ value }) => (
  <span className={`status ${value === 'Pending' || value === 'Due' ? 'warn' : 'ok'}`}>
    {value !== 'Pending' && value !== 'Due' && <Check size={14} />}{value}
  </span>
)

export const Btn = ({ variant = 'primary', className = '', ...rest }) => (
  <button type="button" className={`btn ${variant} ${className}`} {...rest} />
)

export const LinkBtn = ({ to, children }) => (
  <button type="button" className="link" onClick={() => go(to)}>{children} <ArrowRight size={14} /></button>
)

export const Bar = ({ value }) => (
  <span className="bar"><span style={{ width: `${value}%` }} /></span>
)

export function Table({ head, rows }) {
  return (
    <div className="table-wrap">
      <table>
        <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  )
}

export function Modal({ title, onClose, children, className = '' }) {
  return (
    <div className="overlay" onClick={onClose}>
      <div className={`modal ${className}`} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <strong>{title}</strong>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  )
}
