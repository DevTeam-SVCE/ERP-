import { useState } from 'react';
import { useApp } from '../state/AppContext';
import { Button, Card, Chip, Stat } from '../components/ui';
import Head from '../components/Head';
import { Live, inrShort, num, pct, useApi } from '../../api/live';

// GET /principal/departments (one row per department) and, for the open one,
// GET /principal/departments/:id (fees by head and one row per section).
const FILTERS = ['All departments', 'Needs attention'];
const needsAttention = (d) => (d.belowMinStudents || 0) > 0 || (d.openRequests || 0) > 0;

export default function Departments() {
  const { deptFilter } = useApp();
  const [filter, setFilter] = useState(FILTERS[0]);
  const [openId, setOpenId] = useState(null);
  const q = useApi('/principal/departments', undefined, { maxAge: 60000 });

  return (
    <>
      <Head title="Department Oversight" subtitle="Attendance, CIE, eligibility, results and fees for every department." />

      <div className="filters">
        <span className="eyebrow" style={{ marginRight: 6 }}>Department filter</span>
        {FILTERS.map((f) => (
          <button type="button" key={f} className={`filter ${filter === f ? 'on' : ''}`} onClick={() => setFilter(f)}>{f}</button>
        ))}
      </div>

      <Live q={q} what="Loading departments…">
        {(data) => {
          const all = data.departments || [];
          let list = all;
          if (deptFilter !== 'All departments') list = list.filter((d) => d.code === deptFilter);
          if (filter === 'Needs attention') list = list.filter(needsAttention);
          const students = all.reduce((s, d) => s + (d.students || 0), 0);
          const below = all.reduce((s, d) => s + (d.belowMinStudents || 0), 0);
          const open = all.reduce((s, d) => s + (d.openRequests || 0), 0);
          return (
            <>
              <div className="grid g4">
                <Stat label="Departments" value={String(all.length).padStart(2, '0')} hint={`AY ${data.academicYear}`} />
                <Stat label="Students" value={num(students)} hint={`${num(all.reduce((s, d) => s + (d.faculty || 0), 0))} faculty`} />
                <Stat label="Below minimum attendance" value={num(below)} hint="Students across all departments" />
                <Stat label="Open requests" value={num(open)} hint="Scoped to departments" />
              </div>

              <Card>
                <h3>Department performance</h3>
                <div className="stack" style={{ marginTop: 14 }}>
                  {list.map((d) => (
                    <div key={d.departmentId}>
                      <div className="qrow" style={{ padding: '14px 18px' }}>
                        <div>
                          <b style={{ fontSize: 14 }}>{d.name}</b>
                          <small>
                            {d.code} • {num(d.students)} students • {d.sections} sections • Attendance {pct(d.attendancePercent)}
                            {' '}• CIE approved {pct(d.ciePercentApproved)} • {data.labels?.resultsPassPercent || 'Subject pass rate'} {pct(d.resultsPassPercent)}
                            {' '}• Fees outstanding {inrShort(d.fees?.outstanding)} • {d.openRequests || 0} open requests
                          </small>
                        </div>
                        <span className="row" style={{ gap: 8 }}>
                          {needsAttention(d) && <Chip tone="warn">Needs attention</Chip>}
                          <Button variant={openId === d.departmentId ? 'primary' : 'ghost'} size="sm"
                            onClick={() => setOpenId(openId === d.departmentId ? null : d.departmentId)}>
                            {openId === d.departmentId ? 'Hide sections' : 'Open department'}
                          </Button>
                        </span>
                      </div>
                      {openId === d.departmentId && <DepartmentDetail id={d.departmentId} />}
                    </div>
                  ))}
                  {list.length === 0 && <p className="muted">No departments match this filter.</p>}
                </div>
              </Card>
            </>
          );
        }}
      </Live>
    </>
  );
}

function DepartmentDetail({ id }) {
  const q = useApi(`/principal/departments/${id}`);
  return (
    <div style={{ padding: '4px 18px 16px' }}>
      <Live q={q} what="Loading sections…">
        {(d) => (
          <>
            <table className="tbl">
              <thead>
                <tr><th>Section</th><th>Students</th><th>Subjects</th><th>Class teacher</th><th>Attendance</th><th>IA</th><th>Eligible</th><th>Fees outstanding</th></tr>
              </thead>
              <tbody>
                {(d.sections || []).map((s) => (
                  <tr key={s.sectionId}>
                    <td>{s.label}</td><td>{s.students}</td><td>{s.subjects}</td><td>{s.classTeacher || '—'}</td>
                    <td>{pct(s.attendancePercent)}</td><td><Chip>{s.iaStatus}</Chip></td>
                    <td>{s.eligible} / {s.eligibilityTotal}</td><td>{inrShort(s.feesOutstanding)}</td>
                  </tr>
                ))}
                {!(d.sections || []).length && <tr><td colSpan={8} className="muted">No sections this year.</td></tr>}
              </tbody>
            </table>
            <p className="small muted" style={{ marginTop: 8 }}>
              Fees: demanded {inrShort(d.fees?.demanded)} • collected {inrShort(d.fees?.collected)} • outstanding {inrShort(d.fees?.outstanding)} • overdue {inrShort(d.fees?.overdue)}
            </p>
          </>
        )}
      </Live>
    </div>
  );
}
