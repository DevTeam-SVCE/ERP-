// Request workflow screens shared by every portal that raises or decides
// requests (GET/POST /requests/*). Approvers: class teacher, HOD, lab
// in-charge, dean, principal. Requesters: student (incl. CR), parent,
// faculty, lab technician. The server decides who may see and act.
import { useState } from "react";
import { Ban, ChevronRight, Plus, Send, TriangleAlert } from "lucide-react";
import { api } from "../api/client";
import { Live, fmtDate, useApi } from "../api/live";
import { Badge, Button, Card, Input, Modal, PageHead, Select, StatCard, Tabs, Table, Textarea } from "../ui/components";

const STATUS = {
  submitted: ["Submitted", "info"], under_review: ["Under review", "warn"], pending: ["Waiting", "warn"],
  approved: ["Approved", "ok"], rejected: ["Rejected", "danger"], withdrawn: ["Withdrawn", undefined],
  forwarded: ["Forwarded", "info"], escalated: ["Escalated", "hot"], skipped: ["Skipped", undefined],
};
export const StatusBadge = ({ s }) => { const [l, t] = STATUS[s] || [String(s || "–").replace(/_/g, " "), undefined]; return <Badge tone={t}>{l}</Badge>; };
const ROLE = { class_teacher: "Class teacher", hod: "HOD", dean: "Dean", principal: "Principal", mentor: "Mentor", lab_incharge: "Lab in-charge", faculty: "Faculty" };
const role = (r) => ROLE[r] || String(r || "–").replace(/_/g, " ");
const dates = (r) => (r.fromDate ? `${fmtDate(r.fromDate)}${r.toDate && r.toDate !== r.fromDate ? ` – ${fmtDate(r.toDate)}` : ""}` : "–");

/** One request: details, timeline and the actions the server allows for this user. */
export function RequestDetail({ id, onClose, onChanged }) {
  const q = useApi(`/requests/${id}`);
  const [remarks, setRemarks] = useState("");
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const act = async (kind, path, body, needRemarks) => {
    if (needRemarks && !remarks.trim()) { setErr("Add remarks first."); return; }
    setBusy(kind); setErr("");
    try { await api.post(path, body); onChanged(kind); }
    catch (e) { setErr(e.message || "Could not save."); } finally { setBusy(""); }
  };
  const d = q.data;
  const a = d?.actions || {};
  const actions = d && (
    <>
      {a.canWithdraw && <Button variant="ghost" icon={Ban} disabled={!!busy} onClick={() => act("withdrawn", `/requests/${id}/cancel`, {})}>Withdraw</Button>}
      {a.canEscalate && <Button icon={TriangleAlert} disabled={!!busy} onClick={() => act("escalated", `/requests/${id}/escalate`, {})}>Escalate</Button>}
      {a.canDecide && <>
        <Button disabled={!!busy} onClick={() => act("forwarded", `/requests/${id}/decision`, { decision: "forward", remarks: remarks.trim() }, true)}>Forward</Button>
        <Button variant="danger" disabled={!!busy} onClick={() => act("rejected", `/requests/${id}/decision`, { decision: "reject", remarks: remarks.trim() }, true)}>Reject</Button>
        <Button variant="primary" disabled={!!busy} onClick={() => act("approved", `/requests/${id}/decision`, { decision: "approve", ...(remarks.trim() ? { remarks: remarks.trim() } : {}) })}>Approve</Button>
      </>}
      <Button variant="ghost" onClick={onClose}>Close</Button>
    </>
  );
  return (
    <Modal title={d ? `${d.type}${d.subject ? ` · ${d.subject}` : ""}` : "Request"} onClose={onClose} wide actions={actions}>
      <Live q={q} what="Loading request…">
        {(r) => (
          <div className="rq-detail">
            <div className="rq-meta">
              <div><small>Status</small><StatusBadge s={r.status} /></div>
              <div><small>Raised by</small><b>{r.requester}</b></div>
              <div><small>Section</small><b>{r.section || "–"}</b></div>
              <div><small>Dates</small><b>{dates(r)}</b></div>
              <div><small>Waiting on</small><b>{r.current ? `${role(r.current.approverRole)}${r.current.approvers?.length ? ` (${r.current.approvers.join(", ")})` : ""}` : "–"}</b></div>
              <div><small>Due</small><b className={r.overdue ? "rq-bad" : undefined}>{r.dueAt ? fmtDate(r.dueAt) : "–"}{r.overdue ? " · overdue" : ""}</b></div>
            </div>
            {r.description && <p className="rq-desc">{r.description}</p>}
            <h3 className="rq-h">Timeline</h3>
            <ol className="rq-timeline">
              {(r.timeline || []).map((t, i) => (
                <li key={i} className={`rq-step ${t.status}`}>
                  <span className="rq-dot" aria-hidden />
                  <div>
                    <b>Level {t.level} · {role(t.role)}</b> <StatusBadge s={t.status} />
                    <small>{t.by ? `${t.by} · ` : ""}{t.decidedAt ? `decided ${fmtDate(t.decidedAt)}` : `reached ${fmtDate(t.reachedAt)}`}{t.escalated ? " · escalated" : ""}</small>
                    {t.remarks && <p>“{t.remarks}”</p>}
                  </div>
                </li>
              ))}
            </ol>
            {a.canDecide && <Textarea label="Remarks" hint="Required to reject or forward" rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} />}
          </div>
        )}
      </Live>
      {err && <p className="rq-bad" role="alert">{err}</p>}
    </Modal>
  );
}

/** Approver's inbox: requests waiting at my level, and the ones I decided. */
export function RequestInbox({ title = "Requests", sub = "Requests waiting for your decision", toast }) {
  const [tab, setTab] = useState("pending");
  const [open, setOpen] = useState(null);
  const pending = useApi("/requests/inbox", { status: "pending" });
  const decided = useApi("/requests/inbox", { status: "decided" });
  const q = tab === "pending" ? pending : decided;
  const p = pending.data || [];
  const changed = (kind) => { setOpen(null); pending.reload(); decided.reload(); toast?.(`Request ${kind}.`); };
  return (
    <div className="rq">
      <PageHead title={title} sub={sub} />
      <div className="rq-stats">
        <StatCard label="Waiting for you" value={pending.data ? p.length : "…"} note="At your level" />
        <StatCard label="Overdue" value={pending.data ? p.filter((r) => r.overdue).length : "…"} tone={p.some((r) => r.overdue) ? "danger" : undefined} note="Past the due time" />
        <StatCard label="Decided by you" value={decided.data ? decided.data.length : "…"} note="Approved, rejected or forwarded" />
      </div>
      <Card>
        <Tabs value={tab} onChange={setTab} tabs={[{ value: "pending", label: `Pending${pending.data ? ` (${p.length})` : ""}` }, { value: "decided", label: "Decided" }]} />
        <Live q={q} what="Loading requests…">
          {(rows) => (
            <Table rowKey={(r) => r.requestId} rows={rows} empty={tab === "pending" ? "Nothing is waiting for you." : "You have not decided any requests yet."}
              columns={[
                { key: "type", label: "Request", render: (r) => <span><b>{r.type}</b>{r.subject ? <small className="rq-sub">{r.subject}</small> : null}</span> },
                { key: "requester", label: "Raised by", render: (r) => <span>{r.requester}<small className="rq-sub">{r.section || r.requesterKind}</small></span> },
                { key: "dates", label: "Dates", render: dates },
                { key: "dueAt", label: "Due", render: (r) => <span className={r.overdue ? "rq-bad" : undefined}>{r.dueAt ? fmtDate(r.dueAt) : "–"}</span> },
                { key: "status", label: "Status", render: (r) => <StatusBadge s={r.overdue && tab === "pending" ? "escalated" : r.status} /> },
                { key: "open", label: "", render: (r) => <Button size="sm" icon={ChevronRight} onClick={() => setOpen(r.requestId)}>{tab === "pending" ? "Review" : "View"}</Button> },
              ]} />
          )}
        </Live>
      </Card>
      {open && <RequestDetail id={open} onClose={() => setOpen(null)} onChanged={changed} />}
    </div>
  );
}

function NewRequest({ onClose, onDone, filter }) {
  const types = useApi("/requests/types");
  const [v, setV] = useState({ requestTypeId: "", subject: "", description: "", fromDate: "", toDate: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const list = (types.data || []).filter(filter || (() => true));
  const typeId = v.requestTypeId || list[0]?.requestTypeId || "";
  const type = list.find((t) => String(t.requestTypeId) === String(typeId));
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  const send = async () => {
    if (!typeId || !v.subject.trim()) { setErr("Choose a type and add a subject."); return; }
    if (type?.requiresDates && (!v.fromDate || !v.toDate)) { setErr("This request needs a from and a to date."); return; }
    setBusy(true); setErr("");
    try {
      await api.post("/requests", {
        requestTypeId: Number(typeId), subject: v.subject.trim(), ...(v.description.trim() ? { description: v.description.trim() } : {}),
        ...(v.fromDate ? { fromDate: v.fromDate } : {}), ...(v.toDate ? { toDate: v.toDate } : {}),
      });
      onDone();
    } catch (e) { setErr(e.message || "Could not send the request."); } finally { setBusy(false); }
  };
  const rule = type?.decisionRules?.length ? type.decisionRules.map((r) => `${r.maxDays ? `up to ${r.maxDays} days: ` : ""}${role(r.decidedBy)}`).join(" · ") : null;
  return (
    <Modal title="New request" onClose={onClose} actions={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button variant="primary" icon={Send} disabled={busy || !list.length} onClick={send}>{busy ? "Sending…" : "Send request"}</Button>
    </>}>
      <Live q={types} what="Loading request types…">
        {() => !list.length ? <p className="ui-muted">There is no request type you can raise.</p> : (
          <div className="rq-form">
            <Select label="Type" value={typeId} onChange={set("requestTypeId")} options={list.map((t) => ({ value: t.requestTypeId, label: t.name }))} hint={type?.description} />
            {rule && <p className="ui-muted rq-small">Decided by: {rule}</p>}
            <Input label="Subject" value={v.subject} onChange={set("subject")} maxLength={200} />
            <Textarea label="Details" rows={4} value={v.description} onChange={set("description")} />
            {type?.requiresDates && <div className="rq-two">
              <Input label="From" type="date" value={v.fromDate} onChange={set("fromDate")} />
              <Input label="To" type="date" value={v.toDate} onChange={set("toDate")} />
            </div>}
          </div>
        )}
      </Live>
      {err && <p className="rq-bad" role="alert">{err}</p>}
    </Modal>
  );
}

/** Requester's view: raise a request, follow it, withdraw or escalate it. */
export function MyRequests({ title = "My Requests", sub = "Raise a request and follow it until a decision", toast, typeFilter }) {
  const [status, setStatus] = useState("");
  const [form, setForm] = useState(false);
  const [open, setOpen] = useState(null);
  const q = useApi("/requests/mine", status ? { status } : undefined);
  const rows = q.data || [];
  const done = (msg) => { setForm(false); setOpen(null); q.reload(); toast?.(msg); };
  return (
    <div className="rq">
      <PageHead title={title} sub={sub} actions={<Button variant="primary" icon={Plus} onClick={() => setForm(true)}>New request</Button>} />
      <div className="rq-stats">
        <StatCard label="Open" value={q.data ? rows.filter((r) => ["submitted", "under_review"].includes(r.status)).length : "…"} note="Waiting for a decision" />
        <StatCard label="Approved" value={q.data ? rows.filter((r) => r.status === "approved").length : "…"} tone="ok" />
        <StatCard label="Rejected" value={q.data ? rows.filter((r) => r.status === "rejected").length : "…"} />
      </div>
      <Card>
        <div className="rq-filter">
          <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value)}
            options={[{ value: "", label: "All" }, ...["submitted", "under_review", "approved", "rejected", "withdrawn"].map((s) => ({ value: s, label: STATUS[s][0] }))]} />
        </div>
        <Live q={q} what="Loading your requests…">
          {(list) => (
            <Table rowKey={(r) => r.requestId} rows={list} empty="You have not raised any requests."
              columns={[
                { key: "type", label: "Request", render: (r) => <span><b>{r.type}</b>{r.subject ? <small className="rq-sub">{r.subject}</small> : null}</span> },
                { key: "dates", label: "Dates", render: dates },
                { key: "createdAt", label: "Raised", render: (r) => fmtDate(r.createdAt) },
                { key: "with", label: "Waiting on", render: (r) => (["submitted", "under_review"].includes(r.status) ? role(r.approverRole || r.currentApprover) : "–") },
                { key: "status", label: "Status", render: (r) => <StatusBadge s={r.status} /> },
                { key: "open", label: "", render: (r) => <Button size="sm" icon={ChevronRight} onClick={() => setOpen(r.requestId)}>Open</Button> },
              ]} />
          )}
        </Live>
      </Card>
      {form && <NewRequest filter={typeFilter} onClose={() => setForm(false)} onDone={() => done("Request sent.")} />}
      {open && <RequestDetail id={open} onClose={() => setOpen(null)} onChanged={(k) => done(`Request ${k}.`)} />}
    </div>
  );
}
