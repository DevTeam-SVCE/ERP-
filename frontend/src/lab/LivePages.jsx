// Lab technician pages on the backend (/lab/*, docs/api/lab.md): dashboard,
// equipment and stock, issues and maintenance. Scope (which labs) is decided
// by the server: only labs the technician is assigned to.
import { useState } from "react";
import { AlertTriangle, Plus, Wrench } from "lucide-react";
import { api } from "../api/client";
import { Live, NoRecords, fmtDate, inr, useApi } from "../api/live";
import { Badge, Button, Card, Input, Modal, PageHead, Select, StatCard, Table, Tabs, Textarea, Toast, useToast } from "../ui/components";
import { errText } from "../academic/common";

const EQ = { working: ["Working", "ok"], under_repair: ["Under repair", "warn"], out_of_order: ["Out of order", "danger"], condemned: ["Condemned", undefined] };
const SEV = { low: [undefined], medium: ["info"], high: ["warn"], critical: ["danger"] };
const IS = { open: ["Open", "warn"], in_progress: ["In progress", "info"], resolved: ["Resolved", "ok"], escalated: ["Escalated", "danger"], closed: ["Closed", undefined] };
const B = (map) => ({ s }) => { const [l, t] = map[s] || [String(s || "–").replace(/_/g, " ")]; return <Badge tone={t}>{l}</Badge>; };
const EqBadge = B(EQ); const IsBadge = B(IS);
const SevBadge = ({ s }) => <Badge tone={SEV[s]?.[0]}>{s}</Badge>;
const today = () => new Date().toISOString().slice(0, 10);

function useLabs() {
  const q = useApi("/lab/dashboard", undefined, { maxAge: 15000 });
  return q;
}

// Lab picker shown only when the technician has more than one lab.
function LabPick({ labs, value, onChange }) {
  if (labs.length < 2) return null;
  return <Select label="Lab" value={value} onChange={(e) => onChange(Number(e.target.value))} options={labs.map((l) => ({ value: l.labId, label: `${l.labCode} · ${l.name}` }))} />;
}

function Form({ title, fields, onClose, onSubmit, submit = "Save", danger }) {
  const [v, setV] = useState(() => Object.fromEntries(fields.map((f) => [f.name, f.value ?? ""])));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const go = async () => {
    const miss = fields.find((f) => f.required && !String(v[f.name]).trim());
    if (miss) { setErr(`${miss.label} is required.`); return; }
    setBusy(true); setErr("");
    try { await onSubmit(v); } catch (e) { setErr(errText(e)); } finally { setBusy(false); }
  };
  return (
    <Modal title={title} onClose={onClose} actions={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant={danger ? "danger" : "primary"} disabled={busy} onClick={go}>{busy ? "Saving…" : submit}</Button></>}>
      <div className="rq-form">
        {fields.map((f) => {
          const p = { label: f.label, hint: f.hint, value: v[f.name], onChange: (e) => setV({ ...v, [f.name]: e.target.value }) };
          if (f.options) return <Select key={f.name} {...p} options={f.options} />;
          if (f.area) return <Textarea key={f.name} {...p} rows={3} />;
          return <Input key={f.name} {...p} type={f.type || "text"} min={f.min} max={f.max} />;
        })}
      </div>
      {err && <p className="rq-bad" role="alert">{err}</p>}
    </Modal>
  );
}

export function LabLiveDashboard() {
  const q = useLabs();
  return (
    <div className="ui-page-pad rq">
      <Live q={q} what="Loading your labs…">
        {(d) => {
          const sum = (f) => d.labs.reduce((n, l) => n + f(l), 0);
          return (
            <>
              <PageHead title={`Welcome, ${d.technician.name}`} sub={`${d.labs.length} lab${d.labs.length === 1 ? "" : "s"} · ${d.labs.map((l) => l.labCode).join(", ")}`} />
              <div className="rq-stats">
                <StatCard label="Equipment working" value={sum((l) => l.equipment.working)} note={`${sum((l) => l.equipment.underRepair)} under repair · ${sum((l) => l.equipment.outOfOrder)} out of order`} tone={sum((l) => l.equipment.outOfOrder) ? "warn" : "ok"} />
                <StatCard label="Open issues" value={sum((l) => l.openIssues.length)} note="Reported, not yet resolved" tone={sum((l) => l.openIssues.length) ? "warn" : undefined} />
                <StatCard label="Low stock items" value={sum((l) => l.lowStock.length)} note="At or below reorder level" tone={sum((l) => l.lowStock.length) ? "danger" : undefined} />
                <StatCard label="Consumable requests" value={d.pendingConsumableRequests} note="Waiting for the in-charge" />
              </div>
              {d.labs.map((l) => (
                <Card key={l.labId} title={`${l.labCode} · ${l.name}`} sub={`${l.department} · ${l.location || "—"} · in-charge ${l.inCharge || "not set"}`}>
                  <div className="lab-live-grid">
                    <div>
                      <h3 className="rq-h">Open issues</h3>
                      <Table rowKey={(i) => i.issueId} rows={l.openIssues} empty="No open issues."
                        columns={[
                          { key: "title", label: "Issue", render: (i) => <span><b>{i.title}</b><small className="rq-sub">{fmtDate(i.createdAt)} · {i.assignedTo || "unassigned"}</small></span> },
                          { key: "severity", label: "Severity", render: (i) => <SevBadge s={i.severity} /> },
                          { key: "status", label: "Status", render: (i) => <IsBadge s={i.status} /> },
                        ]} />
                    </div>
                    <div>
                      <h3 className="rq-h">Low stock</h3>
                      <Table rowKey={(s) => s.item} rows={l.lowStock} empty="Stock is fine."
                        columns={[
                          { key: "item", label: "Item", render: (s) => <b>{s.item}</b> },
                          { key: "inStock", label: "In stock", num: true, render: (s) => <span className="rq-bad">{s.inStock} {s.unit}</span> },
                          { key: "reorderLevel", label: "Reorder at", num: true, render: (s) => `${s.reorderLevel} ${s.unit}` },
                        ]} />
                      <h3 className="rq-h">Maintenance due</h3>
                      {l.maintenanceDue.length ? <ul className="ac-list">{l.maintenanceDue.map((m, i) => <li key={i}><b>{m.name || m.equipment}</b> · due {fmtDate(m.nextDueOn || m.dueOn)}</li>)}</ul> : <p className="ui-muted">Nothing due.</p>}
                    </div>
                  </div>
                </Card>
              ))}
            </>
          );
        }}
      </Live>
    </div>
  );
}

export function LabLiveInventory() {
  const [msg, toast] = useToast(2600);
  const labsQ = useLabs();
  const [pick, setPick] = useState(null);
  const [tab, setTab] = useState("equipment");
  const [modal, setModal] = useState(null);
  const labs = labsQ.data?.labs || [];
  const labId = pick || labs[0]?.labId;
  const eq = useApi(labId ? `/lab/labs/${labId}/equipment` : null);
  const co = useApi(labId ? `/lab/labs/${labId}/consumables` : null);
  const done = (m) => { setModal(null); eq.reload(); co.reload(); labsQ.reload?.(); toast(m); };
  const setStatus = async (e, status) => {
    try { await api.put(`/lab/labs/${labId}/equipment/${e.equipmentId}`, { status }); eq.reload(); toast(`${e.name}: ${EQ[status][0].toLowerCase()}.`); } catch (x) { toast(errText(x)); }
  };
  return (
    <div className="ui-page-pad rq">
      <PageHead title="Equipment & Stock" sub="Everything registered in your lab, its condition, and consumable stock"
        actions={<span className="ac-actions"><LabPick labs={labs} value={labId} onChange={setPick} />
          {tab === "equipment" ? <Button variant="primary" icon={Plus} disabled={!labId} onClick={() => setModal({ k: "add" })}>Register equipment</Button>
            : <><Button disabled={!labId} onClick={() => setModal({ k: "stock" })}>Update stock</Button><Button variant="primary" icon={Plus} disabled={!labId} onClick={() => setModal({ k: "req" })}>Request consumables</Button></>}</span>} />
      <Tabs value={tab} onChange={setTab} tabs={[{ value: "equipment", label: "Equipment" }, { value: "stock", label: "Stock & requests" }]} />
      <Live q={labsQ} what="Loading…">{() => !labId ? <NoRecords>You are not assigned to a lab.</NoRecords> : tab === "equipment" ? (
        <Live q={eq} what="Loading equipment…">
          {(rows) => (
            <Card title="Equipment">
              <Table rowKey={(e) => e.equipmentId} rows={rows} empty="Nothing registered yet."
                columns={[
                  { key: "name", label: "Equipment", render: (e) => <span><b>{e.name}</b><small className="rq-sub">{[e.assetTag, e.makeModel, e.category].filter(Boolean).join(" · ")}</small></span> },
                  { key: "quantity", label: "Qty", num: true },
                  { key: "cost", label: "Cost", num: true, render: (e) => (e.cost ? inr(e.cost) : "—") },
                  { key: "maint", label: "Maintenance", render: (e) => (e.lastMaintainedOn ? `Last ${fmtDate(e.lastMaintainedOn)}${e.nextDueOn ? ` · next ${fmtDate(e.nextDueOn)}` : ""}` : "—") },
                  { key: "status", label: "Status", render: (e) => <EqBadge s={e.status} /> },
                  { key: "act", label: "", render: (e) => e.status === "condemned" ? null : (
                    <span className="ac-actions">
                      <Button size="sm" icon={Wrench} onClick={() => setModal({ k: "maint", e })}>Log maintenance</Button>
                      {e.status === "working" ? <Button size="sm" variant="ghost" onClick={() => setStatus(e, "under_repair")}>Mark under repair</Button>
                        : <Button size="sm" variant="ghost" onClick={() => setStatus(e, "working")}>Mark working</Button>}
                    </span>
                  ) },
                ]} />
            </Card>
          )}
        </Live>
      ) : (
        <Live q={co} what="Loading stock…">
          {(c) => (
            <>
              <Card title="Stock">
                <Table rowKey={(s) => s.consumableId} rows={c.stock} empty="No stock items yet."
                  columns={[
                    { key: "item", label: "Item", render: (s) => <b>{s.item}</b> },
                    { key: "inStock", label: "In stock", num: true, render: (s) => <span className={s.low ? "rq-bad" : undefined}>{s.inStock} {s.unit}</span> },
                    { key: "reorderLevel", label: "Reorder at", num: true, render: (s) => `${s.reorderLevel ?? "—"} ${s.unit || ""}` },
                    { key: "low", label: "", render: (s) => (s.low ? <Badge tone="danger">Low</Badge> : <Badge tone="ok">OK</Badge>) },
                  ]} />
              </Card>
              <Card title="Consumable requests" sub="Decided by the lab in-charge in the faculty portal">
                <Table rowKey={(r) => r.requestId} rows={c.requests} empty="No requests."
                  columns={[
                    { key: "item", label: "Item", render: (r) => <span><b>{r.item}</b><small className="rq-sub">{r.justification}</small></span> },
                    { key: "quantity", label: "Qty", num: true },
                    { key: "createdAt", label: "Asked", render: (r) => fmtDate(r.createdAt) },
                    { key: "status", label: "Status", render: (r) => <Badge tone={{ pending: "warn", approved: "info", fulfilled: "ok", rejected: "danger" }[r.status]}>{r.status}</Badge> },
                    { key: "act", label: "", render: (r) => (
                      r.status === "pending" ? <Button size="sm" variant="ghost" onClick={async () => { try { await api.post(`/lab/labs/${labId}/consumable-requests/${r.requestId}/cancel`); done("Request cancelled."); } catch (x) { toast(errText(x)); } }}>Cancel</Button>
                        : r.status === "approved" ? <Button size="sm" onClick={async () => { try { await api.post(`/lab/labs/${labId}/consumable-requests/${r.requestId}/fulfil`); done("Received: stock updated."); } catch (x) { toast(errText(x)); } }}>Mark received</Button> : null
                    ) },
                  ]} />
              </Card>
              {modal?.k === "stock" && <Form title="Update stock count" onClose={() => setModal(null)}
                fields={[{ name: "item", label: "Item", options: [{ value: "", label: "New item…" }, ...c.stock.map((s) => ({ value: String(s.consumableId), label: s.item }))] }, { name: "name", label: "New item name", hint: "Only for a new item" }, { name: "qty", label: "Quantity in stock", type: "number", min: 0, required: true }, { name: "unit", label: "Unit", hint: "pcs, reams, litres…" }, { name: "reorder", label: "Reorder level", type: "number", min: 0 }]}
                onSubmit={async (v) => {
                  const base = { quantityInStock: Number(v.qty), ...(v.unit ? { unit: v.unit } : {}), ...(v.reorder !== "" ? { reorderLevel: Number(v.reorder) } : {}) };
                  if (!v.item && !v.name.trim()) throw new Error("Choose an item or name a new one.");
                  await api.put(`/lab/labs/${labId}/consumables`, { items: [v.item ? { consumableId: Number(v.item), ...base } : { name: v.name.trim(), ...base }] });
                  done("Stock updated.");
                }} />}
              {modal?.k === "req" && <Form title="Request consumables" submit="Send to in-charge" onClose={() => setModal(null)}
                fields={[{ name: "item", label: "Item", options: [{ value: "", label: "Other (type below)" }, ...c.stock.map((s) => ({ value: String(s.consumableId), label: s.item }))] }, { name: "name", label: "Item name", hint: "For an item not in stock" }, { name: "qty", label: "Quantity", type: "number", min: 1, required: true }, { name: "why", label: "Why it is needed", area: true }]}
                onSubmit={async (v) => {
                  if (!v.item && !v.name.trim()) throw new Error("Choose an item or name one.");
                  await api.post(`/lab/labs/${labId}/consumable-requests`, { ...(v.item ? { consumableId: Number(v.item) } : { itemName: v.name.trim() }), quantity: Number(v.qty), ...(v.why ? { justification: v.why } : {}) });
                  done("Request sent to the lab in-charge.");
                }} />}
            </>
          )}
        </Live>
      )}</Live>
      {modal?.k === "add" && <Form title="Register equipment" onClose={() => setModal(null)}
        fields={[{ name: "name", label: "Name", required: true }, { name: "category", label: "Category", hint: "Computer, AV, Network…" }, { name: "assetTag", label: "Asset tag" }, { name: "makeModel", label: "Make / model" }, { name: "quantity", label: "Quantity", type: "number", min: 1, value: "1" }, { name: "purchaseDate", label: "Purchased on", type: "date", max: today() }, { name: "cost", label: "Cost (₹)", type: "number", min: 0 }]}
        onSubmit={async (v) => {
          const body = Object.fromEntries(Object.entries(v).filter(([, x]) => String(x).trim() !== ""));
          if (body.quantity) body.quantity = Number(body.quantity); if (body.cost) body.cost = Number(body.cost);
          await api.post(`/lab/labs/${labId}/equipment`, body); done("Equipment registered.");
        }} />}
      {modal?.k === "maint" && <Form title={`Log maintenance · ${modal.e.name}`} onClose={() => setModal(null)}
        fields={[{ name: "type", label: "Type", value: "corrective", options: ["preventive", "corrective", "calibration", "inspection"] }, { name: "on", label: "Done on", type: "date", max: today(), value: today() }, { name: "next", label: "Next due", type: "date" }, { name: "vendor", label: "Vendor" }, { name: "cost", label: "Cost (₹)", type: "number", min: 0 }, { name: "status", label: "Equipment is now", value: modal.e.status, options: Object.entries(EQ).filter(([k]) => k !== "condemned").map(([value, [label]]) => ({ value, label })) }, { name: "notes", label: "Notes", area: true }]}
        onSubmit={async (v) => {
          await api.post(`/lab/labs/${labId}/equipment/${modal.e.equipmentId}/maintenance`, { maintenanceType: v.type, performedOn: v.on, ...(v.next ? { nextDueOn: v.next } : {}), ...(v.vendor ? { vendor: v.vendor } : {}), ...(v.cost ? { cost: Number(v.cost) } : {}), ...(v.notes ? { notes: v.notes } : {}), ...(v.status !== modal.e.status ? { equipmentStatus: v.status } : {}) });
          done("Maintenance logged.");
        }} />}
      <Toast message={msg} />
    </div>
  );
}

export function LabLiveIssues() {
  const [msg, toast] = useToast(2600);
  const labsQ = useLabs();
  const [pick, setPick] = useState(null);
  const [open, setOpen] = useState(true);
  const [modal, setModal] = useState(false);
  const labs = labsQ.data?.labs || [];
  const labId = pick || labs[0]?.labId;
  const q = useApi(labId ? `/lab/labs/${labId}/issues` : null, open ? { open: true } : undefined);
  const eq = useApi(labId ? `/lab/labs/${labId}/equipment` : null);
  return (
    <div className="ui-page-pad rq">
      <PageHead title="Issues" sub="Report a problem in your lab: it goes to the lab in-charge, who can escalate it to the HOD"
        actions={<span className="ac-actions"><LabPick labs={labs} value={labId} onChange={setPick} /><Button variant="primary" icon={AlertTriangle} disabled={!labId} onClick={() => setModal(true)}>Report an issue</Button></span>} />
      <Tabs value={open ? "open" : "all"} onChange={(v) => setOpen(v === "open")} tabs={[{ value: "open", label: "Open" }, { value: "all", label: "All" }]} />
      <Live q={q} what="Loading issues…">
        {(rows) => (
          <Card title={open ? "Open issues" : "All issues"}>
            <Table rowKey={(i) => i.issueId} rows={rows} empty={open ? "No open issues." : "No issues reported."}
              columns={[
                { key: "title", label: "Issue", render: (i) => <span><b>{i.title}</b><small className="rq-sub">{i.description}</small></span> },
                { key: "equipment", label: "Equipment", render: (i) => i.equipment || "—" },
                { key: "severity", label: "Severity", render: (i) => <SevBadge s={i.severity} /> },
                { key: "who", label: "With", render: (i) => i.escalatedTo ? <span>{i.escalatedTo}<small className="rq-sub">escalated: {i.escalationReason}</small></span> : (i.assignedTo || "—") },
                { key: "createdAt", label: "Reported", render: (i) => fmtDate(i.createdAt) },
                { key: "status", label: "Status", render: (i) => <span><IsBadge s={i.status} />{i.resolutionNotes ? <small className="rq-sub">{i.resolutionNotes}</small> : null}</span> },
              ]} />
          </Card>
        )}
      </Live>
      {modal && <Form title="Report an issue" submit="Report" onClose={() => setModal(false)}
        fields={[{ name: "title", label: "What is wrong", required: true }, { name: "description", label: "Details", area: true, required: true }, { name: "severity", label: "Severity", value: "medium", options: ["low", "medium", "high", "critical"] }, { name: "equipmentId", label: "Equipment", options: [{ value: "", label: "Not about one item" }, ...(eq.data || []).map((e) => ({ value: String(e.equipmentId), label: `${e.name}${e.assetTag ? ` (${e.assetTag})` : ""}` }))] }]}
        onSubmit={async (v) => {
          await api.post(`/lab/labs/${labId}/issues`, { title: v.title.trim(), description: v.description.trim(), severity: v.severity, ...(v.equipmentId ? { equipmentId: Number(v.equipmentId) } : {}) });
          setModal(false); q.reload(); labsQ.reload?.(); toast("Issue reported to the lab in-charge.");
        }} />}
      <Toast message={msg} />
    </div>
  );
}
