import { useApp } from '../state/AppContext';
import { Button, Card } from '../components/ui';
import Head from '../components/Head';
import { reportCards } from '../data';
import { sampleOnly } from "../../ui/components";

const DETAIL_FOR = { finance: 'reportFinance', admissions: 'reportAdmissions', placement: 'reportPlacement' };

export default function Reports() {
  const { openModal, toast } = useApp();
  const openReport = (id) =>
    id === 'academic' ? openModal('reportPreview', { standalone: true }) : openModal('detail', { id: DETAIL_FOR[id] });

  return (
    <>
      <Head back title="Institutional Reports" subtitle="Access consolidated reports prepared for institutional review and governance." />

      <div className="grid g4">
        {reportCards.map((r) => (
          <Card key={r.id} className="stack" style={{ justifyContent: 'space-between' }}>
            <div>
              <h3>{r.title}</h3>
              <p className="sub" style={{ marginTop: 6 }}>{r.sub}</p>
            </div>
            <div><Button size="sm" variant="ghost" onClick={() => openReport(r.id)}>Open report</Button></div>
          </Card>
        ))}
      </div>

      <Card>
        <div className="row between" style={{ flexWrap: 'wrap' }}>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <span className="eyebrow">Report actions</span>
            <Button size="sm" onClick={() => openModal('reportBuilder')}>＋ Build report</Button>
            <Button size="sm" variant="ghost" onClick={() => openModal('dataRequest')}>＋ Request report</Button>
            <Button size="sm" variant="ghost" onClick={() => openModal('scheduleReport')}>◷ Schedule</Button>
            <Button size="sm" variant="ghost" onClick={() => openModal('shareReport')}>↗ Share</Button>
            <Button size="sm" variant="ghost" onClick={() => toast(sampleOnly('Export started: Institutional performance report (PDF)'))}>↓ Export PDF</Button>
            <Button size="sm" variant="ghost" onClick={() => toast(sampleOnly('Export started: Institutional performance report (Excel)'))}>↓ Export Excel</Button>
          </div>
        </div>
      </Card>

      <Card>
        <h3>Reporting workspace</h3>
        <p className="sub">Create a tailored view, request missing information or automate recurring governance packs.</p>
        <div className="grid g3" style={{ marginTop: 14 }}>
          <div className="item-card stack">
            <h4>Build a custom report</h4>
            <p className="small muted">Choose reporting period, departments, metrics and output format.</p>
            <button type="button" className="link" style={{ textAlign: 'left' }} onClick={() => openModal('reportBuilder')}>Configure report →</button>
          </div>
          <div className="item-card stack">
            <h4>Submit a report request</h4>
            <p className="small muted">Assign an owner, specify required evidence and set a due date.</p>
            <button type="button" className="link" style={{ textAlign: 'left' }} onClick={() => openModal('dataRequest')}>Create request →</button>
          </div>
          <div className="item-card stack">
            <h4>Schedule recurring reports</h4>
            <p className="small muted">Automate monthly governance packs and recipient delivery.</p>
            <button type="button" className="link" style={{ textAlign: 'left' }} onClick={() => openModal('scheduleReport')}>Set schedule →</button>
          </div>
        </div>
        <p className="small muted" style={{ marginTop: 12 }}>Illustrative prototype figures. Reports require source verification and Principal review before circulation.</p>
      </Card>
    </>
  );
}
