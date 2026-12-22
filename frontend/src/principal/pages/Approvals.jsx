import { useState } from 'react';
import { useApp } from '../state/AppContext';
import { Button, Card, Chip, Stat } from '../components/ui';
import Head from '../components/Head';
import { Live, fmtDate, num, useApi } from '../../api/live';
import { api } from '../../api/client';
import { Modal, Textarea } from '../../ui/components';

// GET /requests/inbox?status=pending|decided — requests at the principal's level.
// POST /requests/:id/decision { decision: approve|reject|forward, remarks } (remarks required to reject / forward).
const pad = (n) => String(n).padStart(2, '0');

export default function Approvals() {
  const { toast } = useApp();
  const [tab, setTab] = useState('pending');
  const [category, setCategory] = useState('All requests');
  const [deciding, setDeciding] = useState(null);
  const pending = useApi('/requests/inbox', { status: 'pending' });
  const decided = useApi('/requests/inbox', { status: 'decided' });
  const q = tab === 'pending' ? pending : decided;

  return (
    <>
      <Head back title="Institutional Approvals" subtitle="Requests that need the principal's decision, and the ones you decided." />

      <div className="grid g4">
        <Stat label="Pending principal decisions" value={pad((pending.data || []).length)} hint={`${pad((pending.data || []).filter((r) => r.overdue).length)} overdue`} />
        <Stat label="Decided by you" value={pad((decided.data || []).length)} hint="Latest first" />
        <Stat label="Oldest waiting" value={(pending.data || []).length ? fmtDate(pending.data[pending.data.length - 1].createdAt) : '—'} hint="Raised on" />
        <Stat label="Next due" value={(pending.data || []).length ? fmtDate(pending.data[0].dueAt) : '—'} hint="Most urgent first" />
      </div>

      <Card>
        <div className="row between">
          <div><h3>Principal Decision Queue</h3><p className="sub">Transfer certificates, branch changes and other requests at your level.</p></div>
          <div className="filters" style={{ margin: 0 }}>
            {[['pending', 'Pending'], ['decided', 'Decided']].map(([k, l]) => (
              <button type="button" key={k} className={`filter ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{l}</button>
            ))}
          </div>
        </div>
        <Live q={q} what="Loading requests…">
          {(rows) => {
            const cats = ['All requests', ...new Set(rows.map((r) => r.type))];
            const shown = category === 'All requests' ? rows : rows.filter((r) => r.type === category);
            return (
              <>
                <div className="filters" style={{ margin: '12px 0' }}>
                  {cats.map((c) => (
                    <button type="button" key={c} className={`filter ${category === c ? 'on' : ''}`} onClick={() => setCategory(c)}>
                      {c} {pad(c === 'All requests' ? rows.length : rows.filter((r) => r.type === c).length)}
                    </button>
                  ))}
                </div>
                <div className="stack">
                  {shown.map((r) => (
                    <div className="item-card" key={r.requestId}>
                      <div className="row between">
                        <h4>{r.type}{r.subject ? ` • ${r.subject}` : ''}</h4>
                        <Chip tone={r.overdue ? 'danger' : tab === 'pending' ? 'warn' : 'ok'}>{r.overdue ? 'Overdue' : tab === 'pending' ? 'Awaiting principal' : r.status}</Chip>
                      </div>
                      <p className="small muted" style={{ margin: '3px 0 8px' }}>{r.requester}{r.section ? ` • ${r.section}` : ''}{r.fromDate ? ` • ${fmtDate(r.fromDate)} – ${fmtDate(r.toDate)}` : ''}</p>
                      <div className="row between small">
                        <span>Raised {fmtDate(r.createdAt)}{r.dueAt ? ` • due ${fmtDate(r.dueAt)}` : ''}</span>
                        {tab === 'pending' && <Button size="sm" onClick={() => setDeciding(r)}>Review request</Button>}
                      </div>
                    </div>
                  ))}
                  {!shown.length && <p className="muted">{tab === 'pending' ? 'Nothing is waiting on you.' : 'You have not decided any requests yet.'}</p>}
                </div>
              </>
            );
          }}
        </Live>
      </Card>

      {deciding && (
        <DecideModal request={deciding} onClose={() => setDeciding(null)}
          onDone={(msg) => { setDeciding(null); pending.reload(); decided.reload(); toast?.(msg); }} />
      )}
    </>
  );
}

function DecideModal({ request, onClose, onDone }) {
  const [remarks, setRemarks] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const decide = async (decision) => {
    if (decision !== 'approve' && !remarks.trim()) { setError('Add remarks to reject or forward.'); return; }
    setBusy(true); setError('');
    try {
      await api.post(`/requests/${request.requestId}/decision`, { decision, remarks: remarks.trim() || undefined });
      onDone(decision === 'approve' ? 'Request approved' : decision === 'reject' ? 'Request rejected' : 'Request forwarded');
    } catch (e) {
      setError(e.message || 'Could not save the decision.');
      setBusy(false);
    }
  };
  return (
    <Modal title={`${request.type}${request.subject ? ` • ${request.subject}` : ''}`} onClose={onClose}
      actions={<>
        <button type="button" className="ui-btn" disabled={busy} onClick={() => decide('forward')}>Forward</button>
        <button type="button" className="ui-btn danger" disabled={busy} onClick={() => decide('reject')}>Reject</button>
        <button type="button" className="ui-btn primary" disabled={busy} onClick={() => decide('approve')}>Approve</button>
      </>}>
      <p>{request.requester}{request.section ? ` • ${request.section}` : ''}</p>
      {request.description && <p className="muted">{request.description}</p>}
      <p className="small muted">Raised {fmtDate(request.createdAt)}{request.dueAt ? ` • due ${fmtDate(request.dueAt)}` : ''} • level {num(request.level)}</p>
      <Textarea label="Remarks" hint="Required to reject or forward" value={remarks} onChange={(e) => setRemarks(e.target.value)} rows={3} />
      {error && <p className="ui-field-error" role="alert">{error}</p>}
    </Modal>
  );
}
