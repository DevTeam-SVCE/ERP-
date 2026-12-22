import { Utensils } from 'lucide-react'
import { days, timetable } from '../data.js'

const tone = (subject, day) =>
  subject.startsWith('Lab') ? 'green' : subject === 'DBMS' ? (day === 3 ? 'green' : 'pink') : ''

export default function Timetable({ compact }) {
  return (
    <div className="table-wrap">
      <table className={compact ? 'timetable compact' : 'timetable'}>
        <thead><tr><th>Time</th>{days.map((d) => <th key={d}>{d}</th>)}</tr></thead>
        <tbody>
          {timetable.map(([time, classes]) => (
            <tr key={time}>
              <th>{time}</th>
              {classes
                ? classes.map((c, i) => <td key={i}><span className={tone(c, i)}>{c}</span></td>)
                : <td colSpan={days.length} className="lunch"><Utensils size={14} /> Lunch Break</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
