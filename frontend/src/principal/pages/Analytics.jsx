import { Card, Stat } from '../components/ui';
import Head from '../components/Head';
import { SemesterBars } from './Dashboard';
import { departments, INSTITUTION, totalStudents } from '../data';

const Progress = ({ label, value }) => (
  <div style={{ marginTop: 12 }}>
    <div className="row between small"><span>{label}</span><b>{value}%</b></div>
    <div className="hbar" style={{ marginTop: 5 }}><i style={{ width: `${value}%` }} /></div>
  </div>
);

export default function Analytics() {
  const below = departments.filter((d) => d.attendance < 90).length;
  const above80 = departments.filter((d) => d.pass > 80).length;
  const newPct = Math.round((INSTITUTION.newAdmissions / totalStudents) * 100);
  const trend = INSTITUTION.semesterTrend;

  return (
    <>
      <Head title="Institutional Analytics" subtitle="College-wide trends across admissions, fees, academics, attendance and placements." />

      <div className="grid g4">
        <Stat label="NEW ADMISSIONS" value={INSTITUTION.newAdmissions} hint="New students • AY 2026–27" />
        <Stat label="OVERALL PASS RATE" value={`${INSTITUTION.passRate}%`} hint="University examination results" />
        <Stat label="INSTITUTIONAL ATTENDANCE" value={`${INSTITUTION.attendance}%`} hint="College-wide average" />
        <Stat label="FEE REALIZATION" value={`${INSTITUTION.feeCollection}%`} hint="₹4.82 Cr collected • ₹78 L pending" />
      </div>

      <div className="grid g-main">
        <Card>
          <h3>Semester pass rate trend</h3>
          <p className="sub">University results • selected semesters</p>
          <SemesterBars data={trend} />
          <p className="small muted" style={{ textAlign: 'center' }}>↑ {trend[trend.length - 1].value - trend[0].value} percentage points from Sem V to VII</p>
        </Card>

        <Card>
          <h3>College wide indicators</h3>
          <p className="sub">Current performance across key institutional goals</p>
          <Progress label="Attendance" value={INSTITUTION.attendance} />
          <Progress label="Fee realization" value={INSTITUTION.feeCollection} />
          <Progress label="Eligible students placed" value={INSTITUTION.placedPct} />
          <p className="small muted" style={{ marginTop: 10 }}>Placement data • {INSTITUTION.recruiters} recruiters engaged</p>
        </Card>
      </div>

      <div className="grid g2">
        <Card>
          <h3>Admissions &amp; enrolment</h3>
          <p className="sub">Institution-wide student intake snapshot</p>
          <div className="grid g2" style={{ marginTop: 14 }}>
            <Stat tint label="Total students enrolled" value={totalStudents.toLocaleString('en-IN')} />
            <Stat tint label="New admissions this year" value={INSTITUTION.newAdmissions} hint={`${newPct}% of current enrolment`} />
          </div>
          <p className="small muted" style={{ marginTop: 10 }}>Represents this year&apos;s incoming cohort</p>
        </Card>
        <Card>
          <h3>Principal&apos;s attention</h3>
          <p className="sub">Signals worth reviewing at institutional level</p>
          <div className="stack" style={{ marginTop: 14 }}>
            <div className="qrow"><b>{below} departments are below the attendance threshold</b></div>
            <div className="qrow"><b>{above80} departments have a pass rate above 80%</b></div>
            <div className="qrow"><b>{INSTITUTION.recruiters} recruiters engaged with the placement network</b></div>
          </div>
        </Card>
      </div>
      <p className="eyebrow" style={{ textAlign: 'center' }}>Institutional snapshot • Academic year 2026–27 • Odd semester</p>
    </>
  );
}
