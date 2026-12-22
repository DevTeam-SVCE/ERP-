import { useEffect } from 'react';

const PATHS = {
  grid: 'M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z',
  clock: 'M12 7v5l3 2M3 12a9 9 0 1 0 3-6.7M3 4v4h4',
  building: 'M5 21V8l7-5 7 5v13M9 21v-6h6v6M3 21h18',
  chart: 'M4 20V10M10 20V4M16 20v-8M22 20H2',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  dots: 'M5 12h.01M12 12h.01M19 12h.01',
  bell: 'M6 9a6 6 0 1 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2 2 0 0 0 4 0',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-4.5-4.5',
  chevron: 'M6 9l6 6 6-6',
  right: 'M9 6l6 6-6 6',
};

export function Icon({ name, size = 18, strokeWidth = 1.8 }) {
  const dotsMode = name === 'dots';
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={dotsMode ? 3 : strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

export function Crest() {
  return (
    <svg className="crest" viewBox="0 0 48 48" aria-label="College crest">
      <path d="M24 3l17 5v13c0 11-7 19-17 24C14 40 7 32 7 21V8z" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M24 3v42M7 18h34" stroke="currentColor" strokeWidth="1.2" />
      <text x="24" y="14" textAnchor="middle" fontSize="7" fontWeight="700" fill="currentColor">SVCE</text>
      <circle cx="15" cy="28" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.2" />
      <path d="M30 24l6 8h-12z" fill="none" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

export const Card = ({ className = '', children, ...rest }) => (
  <div className={`card ${className}`} {...rest}>{children}</div>
);

export const Button = ({ variant = 'primary', size, className = '', children, ...rest }) => (
  <button type="button" className={`btn ${variant} ${size === 'sm' ? 'sm' : ''} ${className}`} {...rest}>{children}</button>
);

const TONES = {
  ok: ['on track', 'reconciled', 'sanctioned', 'completed', 'approved', 'clear', 'resolved', 'confirmed', 'scheduled', 'recorded', 'enrolled', 'received', 'filed', 'low'],
  danger: ['high priority', 'high', 'escalated', 'overdue', 'returned', 'cancelled'],
  warn: ['follow', 'pending', 'verification', 'needs review', 'under review', 'ready to review', 'reminder sent', 'priority', 'medium', 'awaiting', 'policy decision', 'principal review', 'sla', 'review', 'due'],
};
export function toneFor(text = '') {
  const t = text.toLowerCase();
  for (const tone of ['danger', 'ok', 'warn']) {
    if (TONES[tone].some((k) => t === k || (k.length > 4 && t.includes(k)))) return tone;
  }
  return '';
}
export const Chip = ({ children, tone }) => (
  <span className={`chip ${tone ?? toneFor(String(children))}`}>{children}</span>
);

export function Stat({ label, value, hint, tint, small, action }) {
  return (
    <div className={`stat ${tint ? 'tint' : ''} ${small ? 'sm' : ''}`}>
      <span className="label">{label}</span>
      <span className="value">{value}</span>
      {hint && <span className="hint">{hint}</span>}
      {action}
    </div>
  );
}

export function Field({ label, required, full, hint, children }) {
  return (
    <div className={`field ${full ? 'full' : ''}`}>
      <label>{label}{required && ' *'}</label>
      {children}
      {hint && <span className="hint">{hint}</span>}
    </div>
  );
}

export const Select = ({ value, onChange, options, ...rest }) => (
  <select value={value} onChange={(e) => onChange(e.target.value)} {...rest}>
    {options.map((o) => <option key={o} value={o}>{o}</option>)}
  </select>
);

export function Modal({ title, subtitle, onClose, children, footer, size }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${size ?? ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className="x" aria-label="Close" onClick={onClose}>×</button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function PageHeader({ title, subtitle, back, deptFilter, setDeptFilter, onBack, deptOptions, info }) {
  return (
    <div className="page-head">
      <div className="row" style={{ alignItems: 'flex-start' }}>
        {back && <button type="button" className="back" onClick={onBack}>← Back</button>}
        <div className="page-title">
          <div className="bar" />
          <div>
            <h1>{title}</h1>
            <p>{subtitle}</p>
          </div>
        </div>
      </div>
      <div className="date-block">
        <Icon name="calendar" size={18} />
        <div>
          <b>{info.dateLabel}</b>
          {info.year}
        </div>
        <select className="pill-select" value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} aria-label="Department filter">
          {deptOptions.map((o) => <option key={o}>{o}</option>)}
        </select>
      </div>
    </div>
  );
}
