import { useState } from 'react';
import { useApp } from '../state/AppContext';
import { Button, Card, Stat } from '../components/ui';
import Head from '../components/Head';
import { Live, NoRecords, fmtDate, inr, inrShort, pct, useApi } from '../../api/live';

// GET /principal/fees?groupBy=department|program|head&departmentId=
// GET /principal/fees/defaulters?departmentId=&page=&pageSize=  (named, most overdue first)
const GROUPS = [['department', 'Department'], ['program', 'Program'], ['head', 'Fee head']];
const PAGE_SIZE = 15;

export default function Fees() {
  const { deptFilter } = useApp();
  const [groupBy, setGroupBy] = useState('department');
  const [page, setPage] = useState(1);
  const depts = useApi('/principal/departments', undefined, { maxAge: 60000 });
  const deptId = deptFilter === 'All departments' ? undefined
    : (depts.data?.departments || []).find((d) => d.code === deptFilter)?.departmentId;
  const q = useApi('/principal/fees', { groupBy, ...(deptId ? { departmentId: deptId } : {}) });
  const dq = useApi('/principal/fees/defaulters', { page, pageSize: PAGE_SIZE, ...(deptId ? { departmentId: deptId } : {}) });

  return (
    <>
      <Head back title="Fee Details" subtitle="Fee demand, collection, dues and named defaulters across the college." />

      <Live q={q} what="Loading fees…">
        {(f) => {
          const rows = f[`by${groupBy[0].toUpperCase()}${groupBy.slice(1)}`] || [];
          return (
            <>
              {Number(f.demanded) === 0 && <NoRecords>No fee demands are recorded for {f.academicYear} yet. Figures and defaulters appear once the accounts office sets up fee structures and raises demands.</NoRecords>}
              <div className="grid g4">
                <Stat label="Total fee demand" value={inrShort(f.demanded)} hint={`Academic year ${f.academicYear}`} />
                <Stat label="Fees collected" value={inrShort(f.collected)} hint={`${pct(f.collectionPercent)} of demand`} />
                <Stat label="Outstanding dues" value={inrShort(f.outstanding)} hint="Not yet paid" />
                <Stat label="Overdue" value={inrShort(f.overdue)} hint="Past the due date" />
              </div>

              <Card>
                <div className="row between">
                  <div>
                    <h3>Fee collection by {GROUPS.find((g) => g[0] === groupBy)[1].toLowerCase()}</h3>
                    <p className="sub">Academic year {f.academicYear}{deptFilter !== 'All departments' ? ` • ${deptFilter}` : ''}</p>
                  </div>
                  <div className="filters" style={{ margin: 0 }}>
                    {GROUPS.map(([k, label]) => (
                      <button type="button" key={k} className={`filter ${groupBy === k ? 'on' : ''}`} onClick={() => setGroupBy(k)}>{label}</button>
                    ))}
                  </div>
                </div>
                <table className="tbl">
                  <thead>
                    <tr><th>{GROUPS.find((g) => g[0] === groupBy)[1]}</th><th>Students</th><th>Demand</th><th>Collected</th><th>Outstanding</th><th>Overdue</th><th>Collection</th></tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => {
                      const c = Number(r.demanded) ? (Number(r.collected) / Number(r.demanded)) * 100 : null;
                      return (
                        <tr key={r[groupBy]}>
                          <td>{r[groupBy]}</td><td>{r.students}</td><td>{inrShort(r.demanded)}</td><td>{inrShort(r.collected)}</td>
                          <td>{inrShort(r.outstanding)}</td><td>{inrShort(r.overdue)}</td><td className="strong">{pct(c)}</td>
                        </tr>
                      );
                    })}
                    {!rows.length && <tr><td colSpan={7} className="muted">No fees recorded for this year.</td></tr>}
                  </tbody>
                </table>
              </Card>
            </>
          );
        }}
      </Live>

      <Card>
        <h3>Fee defaulters</h3>
        <p className="sub">Students with dues, most overdue first</p>
        <Live q={dq} what="Loading defaulters…">
          {(d) => {
            const items = d.items || [];
            const total = d.meta?.total || 0;
            const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
            return (
              <>
                <table className="tbl">
                  <thead><tr><th>Student</th><th>USN / Library ID</th><th>Department</th><th>Section</th><th>Due</th><th>Overdue</th><th>Oldest due</th></tr></thead>
                  <tbody>
                    {items.map((s) => (
                      <tr key={s.libraryId}>
                        <td>{s.name}</td><td>{s.usn || s.libraryId}</td><td>{s.department}</td><td>{s.section || '—'}</td>
                        <td>{inr(s.due)}</td><td className="strong">{inr(s.overdue)}</td><td>{fmtDate(s.oldestDueDate)}</td>
                      </tr>
                    ))}
                    {!items.length && <tr><td colSpan={7} className="muted">No students with dues.</td></tr>}
                  </tbody>
                </table>
                {total > PAGE_SIZE && (
                  <div className="row between small" style={{ marginTop: 10 }}>
                    <span className="muted">{total} students • page {page} of {pages}</span>
                    <span className="row" style={{ gap: 8 }}>
                      <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
                      <Button size="sm" variant="ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
                    </span>
                  </div>
                )}
              </>
            );
          }}
        </Live>
      </Card>
    </>
  );
}
