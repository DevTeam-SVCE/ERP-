import { ChevronDown, Calendar } from "lucide-react";
import { TODAY_LABEL } from "./facData";

export function FcHead({ title, sub, children, noDate }) {
  return (
    <div className="fc-title">
      <div><h1>{title}</h1>{sub && <p className="muted">{sub}</p>}</div>
      <div className="fc-title-r">
        {children}
        {!noDate && (
          <>
            <span className="fc-dateinfo"><Calendar size={13} /><span><b>{TODAY_LABEL}</b><small>AY 2026–27 / Odd semester</small></span></span>
            <span className="fc-dept">CSE Department <ChevronDown size={12} /></span>
          </>
        )}
      </div>
    </div>
  );
}

export const Sel = ({ value, onChange, options, label, className = "" }) => (
  <label className={`fc-sel ${className}`}>
    {label && <span>{label}</span>}
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label || "select"}>
      {options.map((o) => (Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o}>{o}</option>))}
    </select>
    <ChevronDown size={12} />
  </label>
);

export const Ring = ({ pct, size = 78, color = "var(--accent)" }) => {
  const r = size / 2 - 6, c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${pct}%`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border)" strokeWidth="7" />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="7" strokeLinecap="round"
        strokeDasharray={`${(pct / 100) * c} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      <text x="50%" y="50%" textAnchor="middle" dominantBaseline="central" fontSize="15" fontWeight="600" fill="var(--text)">{Math.round(pct)}%</text>
    </svg>
  );
};

export const ordinal = (n) => ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th"][n - 1];
