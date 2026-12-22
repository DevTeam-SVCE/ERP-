import { sgpa } from '../data.js'

export function SgpaChart({ labels = 'S', values = false }) {
  const min = 5
  return (
    <div className="bars">
      <div className="y-axis">{[10, 9, 8, 7, 6, 5].map((n) => <span key={n}>{n}</span>)}</div>
      {sgpa.map((v, i) => (
        <div className="bar-col" key={i}>
          <div className="bar-track">
            <div className={i === sgpa.length - 1 ? 'col current' : 'col'} style={{ height: `${((v - min) / (10 - min)) * 100}%` }}>
              {values && <b>{v}</b>}
            </div>
          </div>
          <span>{labels}{labels === 'S' ? '' : ' '}{i + 1}</span>
        </div>
      ))}
    </div>
  )
}

export function TrendChart() {
  const points = [['Aug', 88], ['Sep', 88], ['Oct', 92], ['Nov', 95]]
  const x = (i) => 70 + i * 120
  const y = (v) => 20 + ((100 - v) / 30) * 150
  return (
    <svg viewBox="0 0 460 210" className="trend" role="img" aria-label="Monthly attendance: Aug 88%, Sep 88%, Oct 92%, Nov 95%">
      {[100, 90, 80, 70].map((v) => (
        <g key={v}>
          <line x1="45" x2="450" y1={y(v)} y2={y(v)} className="grid-line" />
          <text x="0" y={y(v) + 4}>{v}%</text>
        </g>
      ))}
      <polyline points={points.map(([, v], i) => `${x(i)},${y(v)}`).join(' ')} />
      {points.map(([m, v], i) => (
        <g key={m}>
          <circle cx={x(i)} cy={y(v)} r="6"><title>{m}: {v}%</title></circle>
          <text x={x(i)} y="200" textAnchor="middle">{m}</text>
        </g>
      ))}
    </svg>
  )
}

export const Ring = ({ value, size = 56, label }) => (
  <div className="ring" style={{ width: size, height: size, background: `conic-gradient(var(--accent) ${value}%, var(--accent-soft) 0)` }}>
    <div>{label && <><b>{value}%</b><span>{label}</span></>}</div>
  </div>
)
