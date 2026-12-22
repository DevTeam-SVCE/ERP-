import { useEffect, useState } from 'react';
import { useApp } from '../state/AppContext';
import { Button, Card, Icon, Stat } from '../components/ui';
import { upcomingEvents, weekDays, weekly } from '../data';
import { Live, inrShort, pct, useApi, weighted } from '../../api/live';
import { SampleTag } from '../../ui/components';

export function SemesterBars({ data }) {
  const last = data.length - 1;
  return (
    <div className="bars" role="img" aria-label="Pass rate by department">
      {data.map((d, i) => (
        <div className="bar-col" key={d.label}>
          <span>{d.value}%</span>
          <div className={`b ${i === last ? 'accent' : i === last - 1 ? 'mid' : ''}`} style={{ height: `${(d.value / 100) * 150}px` }} />
          <small>{d.label}</small>
        </div>
      ))}
    </div>
  );
}

export default function Dashboard() {
  const { setPage, profile: me } = useApp();
  const [slide, setSlide] = useState(0);
  const q = useApi('/principal/dashboard');
  const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  useEffect(() => {
    const t = setInterval(() => setSlide((s) => (s + 1) % upcomingEvents.length), 6000);
    return () => clearInterval(t);
  }, []);

  const ev = upcomingEvents[slide];
  return (
    <>
      <div className="page-head">
        <div className="page-title">
          <div className="bar" />
          <div>
            <h1>Welcome back, {me.name}</h1>
            <p>Your institution at a glance. Key decisions, department performance and upcoming engagements.</p>
          </div>
        </div>
        <div className="date-block">
          <Icon name="calendar" size={18} />
          <div><b>{today}</b>{q.data ? `AY ${q.data.academicYear}` : ''}</div>
          <span className="pill-select">All departments</span>
        </div>
      </div>

      <div className="banner">
        <span className="cal-ic"><Icon name="calendar" size={18} /></span>
        <div className="center">
          <small>Upcoming Events <SampleTag /></small>
          <b>{ev.title}</b>
          <small>{ev.sub}</small>
          <div className="dots">
            {upcomingEvents.map((_, i) => (
              <i key={i} className={i === slide ? 'on' : ''} role="button" aria-label={`Event ${i + 1}`} onClick={() => setSlide(i)} />
            ))}
          </div>
        </div>
        <Button onClick={() => setPage('schedules')}>View</Button>
      </div>

      <div className="grid g-main">
        <Card>
          <h3>Weekly Meeting Schedule <SampleTag /></h3>
          <p className="sub">Principal-level meetings • not connected to the backend yet</p>
          <div className="week">
            <div className="h">TIME</div>
            {weekDays.map((d) => <div className="h" key={d}>{d}</div>)}
            {weekly.map((row) => (
              <FragmentRow key={row.time} row={row} />
            ))}
          </div>
          <div className="row between small" style={{ marginTop: 14 }}>
            <span className="muted">Board, finance, academic and institutional reviews</span>
            <button type="button" className="link" onClick={() => setPage('schedules')}>View full schedule →</button>
          </div>
        </Card>

        <Card>
          <div className="row between">
            <div>
              <h3>Institutional Analytics</h3>
              <p className="sub">Academic &amp; operational overview{q.data ? ` • AY ${q.data.academicYear}` : ''}</p>
            </div>
          </div>
          <Live q={q} what="Loading institution figures…">
            {(d) => {
              const depts = d.departments || [];
              const pass = weighted(depts, 'resultsPassPercent', 'students');
              const att = weighted(depts, 'attendancePercent', 'students');
              const bars = depts.filter((x) => x.resultsPassPercent != null).map((x) => ({ label: x.code, value: Math.round(x.resultsPassPercent) }));
              return (
                <>
                  <div className="grid g3" style={{ gap: 10, marginTop: 14 }}>
                    <Stat tint small label={d.labels?.resultsPassPercent || 'Subject pass rate'} value={pct(pass)} hint={pass == null ? 'No published results yet' : `${d.counts?.students ?? '—'} students`} />
                    <Stat tint small label="Fee collection" value={pct(d.fees?.collectionPercent)} hint={Number(d.fees?.demanded) ? `${inrShort(d.fees?.collected)} received` : 'No fee demands yet'} />
                    <Stat tint small label="Attendance" value={pct(att)} hint={`Across ${d.counts?.departments ?? depts.length} departments`} />
                  </div>
                  <div className="row between" style={{ marginTop: 16 }}>
                    <b style={{ fontSize: 13 }}>Subject pass rate by department</b>
                    <span className="small muted">Latest published results</span>
                  </div>
                  {bars.length ? <SemesterBars data={bars} /> : <p className="small muted">No published results yet.</p>}
                  <div className="qrow" style={{ marginTop: 8 }}>
                    <div><b>{d.requests?.pending ?? 0} requests waiting on you</b><small>{d.requests?.overdue ?? 0} overdue • {d.labs?.escalationsBeyondHod ?? 0} lab issues beyond the HOD</small></div>
                    <Button size="sm" onClick={() => setPage('approvals')}>Review</Button>
                  </div>
                </>
              );
            }}
          </Live>
        </Card>
      </div>
    </>
  );
}

function FragmentRow({ row }) {
  return (
    <>
      <div className="t">{row.time}</div>
      {row.cells.map((c, i) =>
        c ? (
          <div className="c" key={i}><b>{c[0]}</b><span>{c[1]}</span></div>
        ) : (
          <div className="c empty" key={i}><b>—</b><span>—</span></div>
        )
      )}
    </>
  );
}
