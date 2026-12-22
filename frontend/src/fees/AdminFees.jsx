// Admin fee management on /fees/*: collection report, fee structures and
// raising demands, and a student's account (statement, offline payment,
// concession / waiver / late fee, refund). Money is shown as the server
// sends it; every change is audited by the backend.
import { useState } from "react";
import { ChevronRight, Plus, ReceiptIndianRupee, Search, Wand2 } from "lucide-react";
import { api } from "../api/client";
import { Live, NoRecords, fmtDate, inr, pct, useApi } from "../api/live";
import { Badge, Button, Card, Input, Modal, PageHead, Select, StatCard, Table, Tabs, Textarea, Toast, useToast } from "../ui/components";

const HEADS = ["Academic", "Transportation", "Examination", "Laboratory", "Library", "Hostel", "Development", "Sports", "Miscellaneous", "Fine"];
const MODES = ["Cash", "Cheque", "DD", "NEFT", "RTGS", "UPI", "Card", "Other"];
const ADJ = [{ value: "concession", label: "Concession" }, { value: "waiver", label: "Waiver" }, { value: "late_fee", label: "Late fee" }, { value: "late_fee_waiver", label: "Late fee waiver" }];
const today = () => new Date().toISOString().slice(0, 10);
const err = (e) => {
  const d = e?.details;
  if (Array.isArray(d) && d.length) return d.map((x) => x.message).join(" ");
  return e?.message || "Could not save.";
};
const opts = (q, none) => [...(none ? [{ value: "", label: none }] : []), ...(q.data || []).map((x) => ({ value: x.id, label: x.name }))];

function Collection({ year }) {
  const [groupBy, setGroupBy] = useState("department");
  const q = useApi("/fees/reports/collection", { academicYear: year, groupBy });
  return (
    <Live q={q} what="Loading the collection report…">
      {(r) => {
        const rows = r.rows || r.items || r.groups || [];
        const tot = r.totals || rows.reduce((t, x) => ({ demanded: +t.demanded + +x.demanded, collected: +t.collected + +x.collected, outstanding: +t.outstanding + +x.outstanding, overdue: +t.overdue + +x.overdue }), { demanded: 0, collected: 0, outstanding: 0, overdue: 0 });
        return (
          <div className="rq">
            {!Number(tot.demanded) && <NoRecords>No fee demands for {year} yet. Add fee structures, then raise demands, on the Fee structures tab.</NoRecords>}
            <div className="rq-stats">
              <StatCard label="Demanded" value={inr(tot.demanded)} note={`AY ${year}`} />
              <StatCard label="Collected" value={inr(tot.collected)} note={Number(tot.demanded) ? `${pct((100 * tot.collected) / tot.demanded)} of demand` : "—"} tone="ok" />
              <StatCard label="Outstanding" value={inr(tot.outstanding)} />
              <StatCard label="Overdue" value={inr(tot.overdue)} tone={Number(tot.overdue) ? "danger" : undefined} />
            </div>
            <Card title="Collection" action={<Tabs value={groupBy} onChange={setGroupBy} tabs={[{ value: "department", label: "Department" }, { value: "program", label: "Program" }, { value: "head", label: "Fee head" }]} />}>
              <Table rowKey={(x, i) => x[groupBy] ?? i} rows={rows} empty="Nothing collected or demanded yet."
                columns={[
                  { key: groupBy, label: groupBy === "head" ? "Fee head" : groupBy[0].toUpperCase() + groupBy.slice(1), render: (x) => <b>{x[groupBy] ?? x.group ?? "–"}</b> },
                  { key: "students", label: "Students", num: true },
                  { key: "demanded", label: "Demanded", num: true, render: (x) => inr(x.demanded) },
                  { key: "collected", label: "Collected", num: true, render: (x) => inr(x.collected) },
                  { key: "outstanding", label: "Outstanding", num: true, render: (x) => inr(x.outstanding) },
                  { key: "overdue", label: "Overdue", num: true, render: (x) => inr(x.overdue) },
                ]} />
            </Card>
          </div>
        );
      }}
    </Live>
  );
}

function StructureForm({ year, item, onClose, onSaved }) {
  const programs = useApi("/dropdown/program");
  const depts = useApi("/dropdown/department");
  const sems = useApi("/dropdown/semester");
  const [v, setV] = useState(item ? { amount: item.amount, dueDate: item.dueDate || "", description: item.description || "" }
    : { programId: "", departmentId: "", semesterId: "", feeCategory: "Academic", amount: "", dueDate: "", description: "" });
  const [e, setE] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (ev) => setV({ ...v, [k]: ev.target.value });
  const save = async () => {
    if (!item && !v.programId) { setE("Choose a program."); return; }
    if (!(Number(v.amount) > 0)) { setE("Enter an amount above 0."); return; }
    setBusy(true); setE("");
    try {
      if (item) await api.put(`/fees/structures/${item.feeStructureId}`, { amount: Number(v.amount), dueDate: v.dueDate || null, description: v.description || null });
      else await api.post("/fees/structures", {
        academicYear: year, programId: Number(v.programId), ...(v.departmentId ? { departmentId: Number(v.departmentId) } : {}),
        ...(v.semesterId ? { semesterId: Number(v.semesterId) } : {}), feeCategory: v.feeCategory, amount: Number(v.amount),
        ...(v.dueDate ? { dueDate: v.dueDate } : {}), ...(v.description ? { description: v.description } : {}),
      });
      onSaved(item ? "Fee line updated. Demands already raised keep their amount." : "Fee line added.");
    } catch (x) { setE(err(x)); } finally { setBusy(false); }
  };
  return (
    <Modal title={item ? `Edit ${item.head} · ${item.program}` : `New fee line · AY ${year}`} onClose={onClose}
      actions={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save"}</Button></>}>
      <div className="rq-form">
        {!item && <>
          <Select label="Program" value={v.programId} onChange={set("programId")} options={opts(programs, "Choose…")} />
          <div className="rq-two">
            <Select label="Department" value={v.departmentId} onChange={set("departmentId")} options={opts(depts, "All departments")} />
            <Select label="Semester" value={v.semesterId} onChange={set("semesterId")} options={opts(sems, "All semesters")} />
          </div>
          <Select label="Fee head" value={v.feeCategory} onChange={set("feeCategory")} options={HEADS} />
        </>}
        <div className="rq-two">
          <Input label="Amount (₹)" type="number" min="1" step="1" value={v.amount} onChange={set("amount")} />
          <Input label="Due date" type="date" value={v.dueDate} onChange={set("dueDate")} />
        </div>
        <Input label="Description" value={v.description} onChange={set("description")} maxLength={200} />
      </div>
      {e && <p className="rq-bad" role="alert">{e}</p>}
    </Modal>
  );
}

function Structures({ year, toast }) {
  const q = useApi("/fees/structures", { academicYear: year });
  const [form, setForm] = useState(null);
  const [gen, setGen] = useState(false);
  const [busy, setBusy] = useState(false);
  const toggle = async (s) => {
    try { await api.put(`/fees/structures/${s.feeStructureId}`, { isActive: !s.isActive }); q.reload(); toast(s.isActive ? "Fee line switched off." : "Fee line switched on."); }
    catch (x) { toast(err(x)); }
  };
  const generate = async () => {
    setBusy(true);
    try { const r = await api.post("/fees/demands/generate", { academicYear: year }); setGen(false); q.reload(); toast(`${r?.created ?? 0} demand${r?.created === 1 ? "" : "s"} raised.`); }
    catch (x) { toast(err(x)); } finally { setBusy(false); }
  };
  return (
    <div className="rq">
      <Card title={`Fee structure · AY ${year}`} sub="What each program (optionally department and semester) pays per fee head"
        action={<span className="ac-actions"><Button icon={Wand2} onClick={() => setGen(true)} disabled={!(q.data || []).some((s) => s.isActive)}>Raise demands</Button><Button variant="primary" icon={Plus} onClick={() => setForm({})}>Add fee line</Button></span>}>
        <Live q={q} what="Loading fee structures…">
          {(rows) => (
            <Table rowKey={(s) => s.feeStructureId} rows={rows} empty={`No fee lines for ${year} yet. Add one to start.`}
              columns={[
                { key: "head", label: "Fee head", render: (s) => <b>{s.head}</b> },
                { key: "program", label: "Applies to", render: (s) => `${s.program}${s.department ? ` · ${s.department}` : ""}${s.semester ? ` · Sem ${s.semester}` : ""}` },
                { key: "amount", label: "Amount", num: true, render: (s) => inr(s.amount) },
                { key: "dueDate", label: "Due", render: (s) => fmtDate(s.dueDate) },
                { key: "demands", label: "Demands raised", num: true },
                { key: "isActive", label: "Status", render: (s) => <Badge tone={s.isActive ? "ok" : undefined}>{s.isActive ? "Active" : "Off"}</Badge> },
                { key: "act", label: "", render: (s) => <span className="ac-actions"><Button size="sm" onClick={() => setForm({ item: s })}>Edit</Button><Button size="sm" variant="ghost" onClick={() => toggle(s)}>{s.isActive ? "Switch off" : "Switch on"}</Button></span> },
              ]} />
          )}
        </Live>
      </Card>
      {form && <StructureForm year={year} item={form.item} onClose={() => setForm(null)} onSaved={(m) => { setForm(null); q.reload(); toast(m); }} />}
      {gen && (
        <Modal title="Raise fee demands" onClose={() => setGen(false)} actions={<><Button variant="ghost" onClick={() => setGen(false)}>Cancel</Button><Button variant="primary" disabled={busy} onClick={generate}>{busy ? "Raising…" : "Raise demands"}</Button></>}>
          <p>This creates a fee demand for every <b>Enrolled</b> student covered by each active fee line of {year}. Demands that already exist are left as they are, so it is safe to run again after adding lines or students.</p>
        </Modal>
      )}
    </div>
  );
}

function PaymentForm({ student, onClose, onSaved }) {
  const [v, setV] = useState({ amount: "", mode: "Cash", paidOn: today(), reference: "", remarks: "" });
  const [e, setE] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (ev) => setV({ ...v, [k]: ev.target.value });
  const save = async () => {
    if (!(Number(v.amount) > 0)) { setE("Enter the amount received."); return; }
    setBusy(true); setE("");
    try {
      const r = await api.post("/fees/payments/offline", { studentId: student.libraryId, amount: Number(v.amount), mode: v.mode, paidOn: v.paidOn, ...(v.reference ? { reference: v.reference } : {}), ...(v.remarks ? { remarks: v.remarks } : {}) });
      onSaved(`Payment recorded${r?.receiptNumber ? ` · receipt ${r.receiptNumber}` : ""}.`);
    } catch (x) { setE(err(x)); } finally { setBusy(false); }
  };
  return (
    <Modal title={`Record a payment · ${student.name}`} onClose={onClose} actions={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" icon={ReceiptIndianRupee} disabled={busy} onClick={save}>{busy ? "Saving…" : "Record and issue receipt"}</Button></>}>
      <div className="rq-form">
        <div className="rq-two">
          <Input label="Amount (₹)" type="number" min="1" step="0.01" value={v.amount} onChange={set("amount")} />
          <Select label="Mode" value={v.mode} onChange={set("mode")} options={MODES} />
        </div>
        <div className="rq-two">
          <Input label="Paid on" type="date" max={today()} value={v.paidOn} onChange={set("paidOn")} />
          <Input label="Reference" hint="Cheque / UTR number" value={v.reference} onChange={set("reference")} />
        </div>
        <Textarea label="Remarks" rows={2} value={v.remarks} onChange={set("remarks")} />
        <p className="ui-muted rq-small">The amount pays the open demands, oldest due first. It can't be more than the student owes.</p>
      </div>
      {e && <p className="rq-bad" role="alert">{e}</p>}
    </Modal>
  );
}

function AdjustForm({ demand, onClose, onSaved }) {
  const [v, setV] = useState({ kind: "concession", amount: "", reason: "" });
  const [e, setE] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (ev) => setV({ ...v, [k]: ev.target.value });
  const save = async () => {
    if (!(Number(v.amount) > 0)) { setE("Enter an amount."); return; }
    if (v.reason.trim().length < 5) { setE("Give a reason (at least 5 characters)."); return; }
    setBusy(true); setE("");
    try { await api.post("/fees/adjustments", { demandId: demand.demandId, kind: v.kind, amount: Number(v.amount), reason: v.reason.trim() }); onSaved("Adjustment saved."); }
    catch (x) { setE(err(x)); } finally { setBusy(false); }
  };
  return (
    <Modal title={`Adjust ${demand.head} · balance ${inr(demand.balance)}`} onClose={onClose} actions={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={busy} onClick={save}>{busy ? "Saving…" : "Save"}</Button></>}>
      <div className="rq-form">
        <div className="rq-two">
          <Select label="Kind" value={v.kind} onChange={set("kind")} options={ADJ} />
          <Input label="Amount (₹)" type="number" min="1" step="0.01" value={v.amount} onChange={set("amount")} />
        </div>
        <Textarea label="Reason" rows={2} value={v.reason} onChange={set("reason")} />
      </div>
      {e && <p className="rq-bad" role="alert">{e}</p>}
    </Modal>
  );
}

function RefundForm({ payment, onClose, onSaved }) {
  const [v, setV] = useState({ amount: "", reason: "" });
  const [e, setE] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (ev) => setV({ ...v, [k]: ev.target.value });
  const save = async () => {
    if (!(Number(v.amount) > 0)) { setE("Enter an amount."); return; }
    if (v.reason.trim().length < 5) { setE("Give a reason (at least 5 characters)."); return; }
    setBusy(true); setE("");
    try { await api.post("/fees/refunds", { paymentId: payment.paymentId, amount: Number(v.amount), reason: v.reason.trim() }); onSaved("Refund recorded."); }
    catch (x) { setE(err(x)); } finally { setBusy(false); }
  };
  return (
    <Modal title={`Refund · receipt ${payment.receiptNumber}`} onClose={onClose} actions={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="danger" disabled={busy} onClick={save}>{busy ? "Saving…" : "Refund"}</Button></>}>
      <div className="rq-form">
        <Input label={`Amount (₹, paid ${inr(payment.amount)}, refunded ${inr(payment.refunded)})`} type="number" min="1" step="0.01" value={v.amount} onChange={set("amount")} />
        <Textarea label="Reason" rows={2} value={v.reason} onChange={set("reason")} />
      </div>
      {e && <p className="rq-bad" role="alert">{e}</p>}
    </Modal>
  );
}

function StudentAccount({ toast }) {
  const [term, setTerm] = useState("");
  const [search, setSearch] = useState("");
  const [id, setId] = useState(null);
  const found = useApi(search ? "/students/list" : null, { search, pageSize: 8 });
  const st = useApi(id ? `/fees/students/${encodeURIComponent(id)}` : null);
  const [modal, setModal] = useState(null);
  const saved = (m) => { setModal(null); st.reload(); toast(m); };
  return (
    <div className="rq">
      <Card title="Find a student" sub="Search by name, USN or library ID">
        <form className="ac-assign" onSubmit={(e) => { e.preventDefault(); setSearch(term.trim()); }}>
          <Input label="Student" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="e.g. 1CS21CS001" />
          <Button type="submit" variant="primary" icon={Search}>Search</Button>
        </form>
        {search && <Live q={found} what="Searching…">
          {(rows) => (
            <Table rowKey={(s) => s.id} rows={rows} empty="No student matches."
              columns={[
                { key: "name", label: "Student", render: (s) => <span><b>{s.name}</b><small className="rq-sub">{s.usn || s.libraryId}</small></span> },
                { key: "dept", label: "Department", render: (s) => `${s.departmentName} · Sem ${s.semester}${s.sectionName ? ` ${s.sectionName}` : ""}` },
                { key: "status", label: "Status" },
                { key: "open", label: "", render: (s) => <Button size="sm" icon={ChevronRight} onClick={() => setId(s.libraryId || s.id)}>Open account</Button> },
              ]} />
          )}
        </Live>}
      </Card>
      {id && <Live q={st} what="Loading the account…">
        {(a) => (
          <>
            <div className="rq-stats">
              <StatCard label={a.student.name} value={inr(a.totals.due)} note={`due · ${a.student.usn || a.student.libraryId} · ${a.student.department}`} tone={Number(a.totals.overdue) ? "danger" : undefined} />
              <StatCard label="Demanded" value={inr(a.totals.demanded)} />
              <StatCard label="Paid" value={inr(a.totals.paid)} tone="ok" />
              <StatCard label="Exam clearance" value={a.clearance.examEligible ? "Cleared" : "Blocked"} note={a.clearance.examEligible ? "No blocking dues" : `${inr(a.clearance.academic)} academic · ${inr(a.clearance.exam)} exam`} tone={a.clearance.examEligible ? "ok" : "warn"} />
            </div>
            <Card title="Demands" action={<Button variant="primary" icon={ReceiptIndianRupee} disabled={!Number(a.totals.due)} onClick={() => setModal({ k: "pay" })}>Record payment</Button>}>
              <Table rowKey={(d) => d.demandId} rows={a.demands} empty="No demands for this student."
                columns={[
                  { key: "head", label: "Fee head", render: (d) => <span><b>{d.head}</b><small className="rq-sub">AY {d.academicYear}{d.description ? ` · ${d.description}` : ""}</small></span> },
                  { key: "amount", label: "Amount", num: true, render: (d) => inr(d.amount) },
                  { key: "adj", label: "Concession / late fee", num: true, render: (d) => `${inr(d.concession)} / ${inr(d.lateFee)}` },
                  { key: "paid", label: "Paid", num: true, render: (d) => inr(d.paid) },
                  { key: "balance", label: "Balance", num: true, render: (d) => <b className={d.overdue ? "rq-bad" : undefined}>{inr(d.balance)}</b> },
                  { key: "dueDate", label: "Due", render: (d) => fmtDate(d.dueDate) },
                  { key: "status", label: "Status", render: (d) => <Badge tone={d.status === "paid" ? "ok" : d.overdue ? "danger" : "warn"}>{d.overdue && d.status !== "paid" ? "Overdue" : d.status}</Badge> },
                  { key: "act", label: "", render: (d) => <Button size="sm" onClick={() => setModal({ k: "adj", d })}>Adjust</Button> },
                ]} />
            </Card>
            <Card title="Payments">
              <Table rowKey={(p) => p.paymentId} rows={a.payments} empty="No payments yet."
                columns={[
                  { key: "receiptNumber", label: "Receipt", render: (p) => <b>{p.receiptNumber}</b> },
                  { key: "paidOn", label: "Paid on", render: (p) => fmtDate(p.paidOn || p.paidAt) },
                  { key: "mode", label: "Mode" },
                  { key: "amount", label: "Amount", num: true, render: (p) => inr(p.amount) },
                  { key: "refunded", label: "Refunded", num: true, render: (p) => inr(p.refunded) },
                  { key: "status", label: "Status", render: (p) => <Badge tone={p.status === "completed" ? "ok" : undefined}>{p.status}</Badge> },
                  { key: "act", label: "", render: (p) => (p.status === "completed" && Number(p.refunded) < Number(p.amount) ? <Button size="sm" variant="ghost" onClick={() => setModal({ k: "refund", p })}>Refund</Button> : null) },
                ]} />
            </Card>
            {modal?.k === "pay" && <PaymentForm student={a.student} onClose={() => setModal(null)} onSaved={saved} />}
            {modal?.k === "adj" && <AdjustForm demand={modal.d} onClose={() => setModal(null)} onSaved={saved} />}
            {modal?.k === "refund" && <RefundForm payment={modal.p} onClose={() => setModal(null)} onSaved={saved} />}
          </>
        )}
      </Live>}
    </div>
  );
}

export default function AdminFees() {
  const [msg, toast] = useToast(3200);
  const [tab, setTab] = useState("collection");
  const ay = useApi("/settings/academic-year");
  const [year, setYear] = useState("");
  const y = year || ay.data?.academicYear || "";
  const base = Number(String(ay.data?.academicYear || "").slice(0, 4));
  const years = base ? [base + 1, base, base - 1, base - 2].map((n) => `${n}-${String((n + 1) % 100).padStart(2, "0")}`) : [];
  return (
    <div className="ui-page-pad rq">
      <PageHead title="Fee Management" sub="Fee structures, demands, payments and collection" actions={y && <Select label="Academic year" value={y} onChange={(e) => setYear(e.target.value)} options={years} />} />
      <Tabs value={tab} onChange={setTab} tabs={[{ value: "collection", label: "Collection" }, { value: "structures", label: "Fee structures" }, { value: "student", label: "Student account" }]} />
      <Live q={ay} what="Loading…">
        {() => (tab === "collection" ? <Collection year={y} /> : tab === "structures" ? <Structures year={y} toast={toast} /> : <StudentAccount toast={toast} />)}
      </Live>
      <Toast message={msg} />
    </div>
  );
}
