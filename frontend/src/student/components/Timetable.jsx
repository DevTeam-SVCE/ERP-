// Weekly grid from GET /student/timetable slots: { day, period, subjectCode, subject, faculty, room }.
// The backend gives period numbers, not clock times.
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export default function Timetable({ slots = [], compact }) {
  const days = DAYS.filter((d, i) => i < 5 || slots.some((s) => s.day === d))
  const periods = [...new Set(slots.map((s) => s.period))].sort((a, b) => a - b)
  const at = (day, period) => slots.filter((s) => s.day === day && s.period === period)
  return (
    <div className="table-wrap">
      <table className={compact ? 'timetable compact' : 'timetable'}>
        <thead><tr><th>Period</th>{days.map((d) => <th key={d}>{d.slice(0, 3)}</th>)}</tr></thead>
        <tbody>
          {periods.map((p) => (
            <tr key={p}>
              <th>P{p}</th>
              {days.map((d) => (
                <td key={d}>
                  {at(d, p).map((s) => (
                    <span key={s.subjectCode} title={[s.subject, s.faculty, s.room].filter(Boolean).join(' · ')}>{s.subjectCode}</span>
                  ))}
                  {!at(d, p).length && '–'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
