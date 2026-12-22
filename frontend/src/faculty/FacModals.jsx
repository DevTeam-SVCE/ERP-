import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { X } from "lucide-react";
import { useFac } from "./FacContext";
import { TILE_DATA, WEEKS } from "./facData";
import { downloadCSV } from "../lab/labData";

export function Dialog({ eyebrow, title, text, rows, children, actions, wide, onClose }) {
  const { closeModal } = useFac();
  const close = onClose || closeModal;
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className={`modal fc-dialog ${wide ? "wide" : ""}`} role="dialog" aria-modal="true" aria-label={title}>
        <button className="fc-x abs" aria-label="Close" onClick={close}><X size={13} /></button>
        {eyebrow && <p className="fc-eyebrow">{eyebrow}</p>}
        <h2>{title}</h2>
        {text && <p className="muted sm fc-text">{text}</p>}
        {rows && <ul className="fc-rows">{rows.map((r, i) => (Array.isArray(r) ? <li key={i}><span>{r[0]}</span><b>{r[1]}</b></li> : <li key={i}><b>{r}</b></li>))}</ul>}
        {children}
        {actions && (
          <div className="modal-actions">
            {actions.map((a) => (
              <button key={a.label} className={`btn ${a.primary ? "btn-primary" : ""} ${a.danger ? "btn-danger" : ""}`} onClick={() => { if (a.close !== false) close(); a.onClick?.(); }}>{a.label}</button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function FacModals() {
  const { modal, closeModal, activity, toast } = useFac();
  const nav = useNavigate();
  useEffect(() => {
    if (!modal) return;
    const h = (e) => e.key === "Escape" && closeModal();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [modal, closeModal]);
  if (!modal) return null;
  const { type, props: p } = modal;
  const Close = [{ label: "Close", primary: true }];

  if (type === "dialog") return <Dialog {...p} />;
  if (type === "announcement")
    return (
      <Dialog eyebrow="SVCE FACULTY PORTAL / ANNOUNCEMENT" title={p.a.title} text={p.a.text} actions={Close}>
        <div className="fc-grid2"><div><small>DATE</small><b>{p.a.date}</b></div><div><small>TIME</small><b>{p.a.time}</b></div></div>
        <small className="fc-cap">APPLICABLE TO</small><b className="fc-b">{p.a.to}</b>
        <small className="fc-cap">Important instructions</small><p className="muted sm">{p.a.info}</p>
      </Dialog>
    );
  if (type === "activity")
    return (
      <Dialog eyebrow="ACTIVITY DETAILS" title={p.r.text} actions={Close}
        rows={[["Category", p.r.cat], ["Date", `${p.r.date} 2026`], ["Time", p.r.time], ["Status", "Completed"], ["Related module", p.r.mod]]}>
        <p className="muted sm fc-text">This is a demonstration record shown for the prototype activity history.</p>
      </Dialog>
    );
  if (type === "export")
    return (
      <Dialog title="Export activity history" text={`Current filter: ${p.filter}`}
        actions={[
          { label: "Export as CSV", onClick: () => { downloadCSV("activity-history.csv", [["Date", "Time", "Activity", "Category", "Status"], ...p.rows.map((r) => [r.date, r.time, r.text, r.cat, "Completed"])]); toast("CSV exported."); } },
          { label: "Export as PDF", primary: true, close: false, onClick: () => nav2(p) },
          { label: "Cancel" },
        ]}>
        <p className="muted sm">Preview includes the selected filter.</p>
      </Dialog>
    );
  if (type === "exportPreview")
    return (
      <Dialog eyebrow="EXPORT PREVIEW" title="Activity history export" wide text={`Filter: ${p.filter} · ${p.rows.length} demonstration records`}
        actions={[{ label: "Close" }, { label: "Download PDF · demo", primary: true, onClick: () => toast("Demo only — no file is generated.") }]}>
        <p className="muted sm">PDF preview · sample records dated 18–27 November 2026</p>
        <ul className="fc-preview">{p.rows.map((r) => (<li key={r.id}><small>{r.date} · {r.time} · {r.cat}</small><b>{r.text} · Completed</b></li>))}</ul>
        <p className="muted sm">This prototype previews the export selection; it does not generate or download a real file.</p>
      </Dialog>
    );
  if (type === "about")
    return (
      <Dialog title="About Illustrative Data" actions={Close}
        text={`This ${p.what} screen currently displays sample ${p.what === "attendance" ? "student records" : "marks"} for demonstration purposes. These are not live student records or actual college ${p.what === "attendance" ? "attendance submissions" : "marks submissions"}.`}>
        <span className="tag hot">DEMO DATA · Sample records only</span>
      </Dialog>
    );
  if (type === "subject")
    return (
      <Dialog eyebrow="SUBJECT DETAILS" title={p.name} actions={Close}
        rows={[["Subject code", p.code], ["Assigned class", p.cls], ["Day", p.day], ["Period", p.period], ["Time", p.time], ["Room", p.room]]} />
    );
  if (type === "calendar")
    return (
      <Dialog title="Choose attendance date" text="November 2026 · Future dates are not available for marking." actions={[{ label: "Close" }]}>
        <div className="fc-datepick">
          {WEEKS[1].days.map((d) => (
            <button key={d.iso} className={p.value === d.iso ? "on" : ""} onClick={() => { p.onPick(d.iso); closeModal(); }}>{d.short} {d.day}</button>
          ))}
        </div>
      </Dialog>
    );
  if (type === "weeks")
    return (
      <Dialog title="Select a week" actions={[{ label: "Cancel" }]}>
        <p className="fc-cap small">SELECT A WEEK</p>
        <ul className="fc-pick">{WEEKS.map((w, i) => (<li key={w.start}><button className={p.value === i ? "on" : ""} onClick={() => { p.onPick(i); closeModal(); }}>{w.label}</button></li>))}</ul>
      </Dialog>
    );
  if (type === "tile") {
    const t = TILE_DATA[p.name];
    return (
      <Dialog title={p.name} wide actions={Close} text={t.note}>
        <div className="lb-tablewrap"><table className="lb-table"><thead><tr>{t.cols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>{t.rows.map((r, i) => (<tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>))}</tbody></table></div>
      </Dialog>
    );
  }
  if (type === "attach")
    return (
      <Dialog title="Choose a file" text="Prototype sample files only — a real device file picker is not opened." actions={[{ label: "Cancel" }]}>
        <ul className="fc-pick">
          {[["DS_Assignment_Unit3.pdf", "1.8 MB"], ["Stacks_Queues_PS04.docx", "0.9 MB"], ["Assignment_Resources.zip", "4.2 MB"]].map(([n, s]) => (
            <li key={n}><button onClick={() => { p.onPick(`${n} · ${s}`); closeModal(); }}>{n} <small>{s}</small></button></li>
          ))}
        </ul>
      </Dialog>
    );
  if (type === "evaluate") return <Evaluate {...p} />;
  return null;
  function nav2(pp) { closeModal(); setTimeout(() => pp.openPreview(), 0); }
}

function Evaluate({ student, max, onSave }) {
  const { closeModal } = useFac();
  const [v, setV] = useState("");
  const n = Number(v);
  const bad = v === "" || Number.isNaN(n) || n < 0 || n > max;
  return (
    <Dialog title="Evaluate submission" text={`${student[1]} · ${student[0]}`}
      actions={[{ label: "Cancel" }, { label: "Save marks", primary: true, close: false, onClick: () => { if (!bad) { onSave(n); closeModal(); } } }]}>
      <label className="mfield"><span className="mlabel">Marks (out of {max})</span>
        <input className="input" type="number" min="0" max={max} value={v} onChange={(e) => setV(e.target.value)} autoFocus /></label>
      {v !== "" && bad && <span className="field-error">Enter marks between 0 and {max}.</span>}
    </Dialog>
  );
}
