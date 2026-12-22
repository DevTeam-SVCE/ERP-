// Connecting student screens to the backend: one fetch hook and the shared
// loading / error / empty / "Sample data" states. A screen either shows what
// the server returned or says why it cannot; it never falls back to sample
// data silently.
import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Database, Loader, RefreshCw } from 'lucide-react'
import { api } from '../api/client'

/** GET path (+ query). Returns { loading, error, data, reload }. */
export function useApi(path, query) {
  const key = path + (query ? JSON.stringify(query) : '')
  const [state, setState] = useState({ loading: true, error: null, data: null })
  const load = useCallback(() => {
    let alive = true
    setState((s) => ({ ...s, loading: true, error: null }))
    api.get(path, query)
      .then((data) => alive && setState({ loading: false, error: null, data }))
      .catch((error) => alive && setState({ loading: false, error, data: null }))
    return () => { alive = false }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => load(), [load])
  return { ...state, reload: load }
}

export const Loading = ({ what = 'Loading' }) => (
  <p className="muted live-state" role="status"><Loader size={16} className="spin" /> {what}…</p>
)

export function ErrorBox({ error, onRetry }) {
  const msg = error?.status === 403 ? 'Your account cannot see this.'
    : error?.status === 404 ? 'Not found.'
      : error?.message || 'Could not load this.'
  return (
    <div className="live-error" role="alert">
      <AlertTriangle size={18} />
      <span className="grow">{msg}{error?.requestId && error?.status < 500 ? <small> Request id {error.requestId}</small> : null}</span>
      {onRetry && <button type="button" className="btn soft" onClick={onRetry}><RefreshCw size={14} /> Retry</button>}
    </div>
  )
}

export const Empty = ({ children }) => <p className="muted live-state">{children}</p>

/** Renders loading / error first; children(data) once loaded. */
export function Live({ q, what, children }) {
  if (q.loading) return <Loading what={what} />
  if (q.error) return <ErrorBox error={q.error} onRetry={q.reload} />
  return children(q.data)
}

/** Banner for a screen or panel that is not connected to the backend yet. */
export const SampleData = ({ note }) => (
  <div className="sample-banner" role="note">
    <Database size={15} /> <b>Sample data</b> <span>{note || 'This is not connected to the backend yet. The values are examples.'}</span>
  </div>
)

/** Small label for one panel of sample data inside a connected screen. */
export const SampleTag = () => <span className="sample-tag" title="Not connected to the backend yet">Sample data</span>

export const inr = (v) => (v == null || v === '' ? '–'
  : `₹${Number(v).toLocaleString('en-IN', { minimumFractionDigits: Number(v) % 1 ? 2 : 0, maximumFractionDigits: 2 })}`)

export const fmtDate = (v) => {
  if (!v) return '–'
  const d = /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T00:00:00`) : new Date(v)
  return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

export const pct = (v) => (v == null ? '–' : `${Number(v).toFixed(1).replace(/\.0$/, '')}%`)

export const ordinal = (n) => {
  if (n == null) return ''
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`
}
