import { useEffect, useState } from 'react';
import { useApp } from '../state/AppContext';
import { Button, Card, Icon, Stat } from '../components/ui';
import { INSTITUTION, upcomingEvents, weekDays, weekly } from '../data';

export function SemesterBars({ data }) {
  const last = data.length - 1;
  return (
    <div className="bars" role="img" aria-label="Pass rate by semester">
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
            <h1>Welcome back, {me.name.replace('B. M.', 'B.M.')}</h1>
            <p>Your institution at a glance. Key decisions, department performance and upcoming engagements.</p>
          </div>
        </div>
        <div className="date-block">
          <Icon name="calendar" size={18} />
          <div><b>{INSTITUTION.dateLabel}</b>{INSTITUTION.year}</div>
          <span className="pill-select">All departments</span>
        </div>
      </div>

      <div className="banner">
        <span className="cal-ic"><Icon name="calendar" size={18} /></span>
        <div className="center">
          <small>Upcoming Events</small>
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
          <h3>Weekly Meeting Schedule</h3>
          <p className="sub">Principal-level meetings • 02–06 November 2026</p>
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
              <p className="sub">Academic &amp; operational overview • AY 2026–27</p>
            </div>
            <span className="pill-select" style={{ padding: '7px 12px' }}>This year ▾</span>
          </div>
          <div className="grid g3" style={{ gap: 10, marginTop: 14 }}>
            <Stat tint small label="Academic pass rate" value={`${INSTITUTION.passRate}%`} hint="↑ 3.2% vs last year" />
            <Stat tint small label="Fee collection" value={`${INSTITUTION.feeCollection}%`} hint="₹ 4.82 Cr received" />
            <Stat tint small label="Attendance" value={`${INSTITUTION.attendance}%`} hint="Across 8 departments" />
          </div>
          <div className="row between" style={{ marginTop: 16 }}>
            <b style={{ fontSize: 13 }}>Academic performance trend</b>
            <span className="small muted">Pass rate by semester</span>
          </div>
          <SemesterBars data={INSTITUTION.semesterTrend} />
          <div className="qrow" style={{ marginTop: 8 }}>
            <div><b>4 escalated requests</b><small>2 high priority • 2 awaiting review</small></div>
            <Button size="sm" onClick={() => setPage('escalations')}>Review</Button>
          </div>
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
