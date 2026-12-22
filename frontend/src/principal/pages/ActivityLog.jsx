import { useApp } from '../state/AppContext';
import { Card, Chip } from '../components/ui';
import Head from '../components/Head';

export default function ActivityLog() {
  const { activities, setPage } = useApp();
  const total = activities.reduce((s, g) => s + g.items.length, 0);
  return (
    <>
      <Head title="Activity Log" subtitle="Review principal decisions, approvals and institutional updates." />
      <Card>
        <div className="row between">
          <div>
            <h3>Recent activity</h3>
            <p className="sub">Institutional administration · {total} activities</p>
          </div>
          <span className="muted small">Newest first</span>
        </div>
        {activities.map((g) => (
          <div className="timeline-group" key={g.date}>
            <h4>{g.date} <Chip tone="">{g.items.length} activities</Chip></h4>
            {g.items.map((a, i) => (
              <div className="act" key={`${a.time}-${i}`}>
                <time>{a.time}</time>
                <div>
                  <b>{a.title}</b>
                  <p>{a.desc}</p>
                  <div className="tags">
                    {a.tags.map((t) =>
                      t.page ? (
                        <button type="button" key={t.label} className="chip info" style={{ border: 0, cursor: 'pointer' }} onClick={() => setPage(t.page)}>{t.label}</button>
                      ) : (
                        <Chip key={t.label} tone="">{t.label}</Chip>
                      )
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ))}
      </Card>
    </>
  );
}
