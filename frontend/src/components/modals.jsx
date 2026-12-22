import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronDown, Plus, X } from "lucide-react";
import { useApp, metaOf } from "../store";
import { Badge, Brand } from "./ui";
import { sampleOnly } from "../ui/components";

export function Frame({ title, sub, children, footer, wide, onClose }) {
  const app = useApp();
  const closeModal = onClose || app.closeModal;
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && closeModal()}>
      <div className={`modal ${wide ? "modal-wide" : ""}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-top">
          <Brand />
          <button className="icon-btn" aria-label="Close" onClick={closeModal}>
            <X size={14} />
          </button>
        </div>
        <h2>{title}</h2>
        {sub && <p className="muted sm">{sub}</p>}
        {children}
        {footer && <div className="modal-actions">{footer}</div>}
      </div>
    </div>
  );
}

export function FormModal({ title, sub, fields, submit, onSubmit, onClose }) {
  const app = useApp();
  const closeModal = onClose || app.closeModal;
  const [vals, setVals] = useState(() =>
    Object.fromEntries(fields.map((f) => [f.name, f.value ?? (f.type === "select" ? f.options[0] : "")]))
  );
  const [errors, setErrors] = useState({});
  const set = (n, v) => setVals((x) => ({ ...x, [n]: v }));

  const send = (e) => {
    e.preventDefault();
    const errs = {};
    fields.forEach((f) => {
      if (f.required && !String(vals[f.name] || "").trim()) errs[f.name] = "This field is required.";
    });
    setErrors(errs);
    if (Object.keys(errs).length) return;
    closeModal();
    onSubmit(vals);
  };

  return (
    <Frame title={title} sub={sub} onClose={closeModal}>
      <form onSubmit={send} noValidate>
        {fields.map((f) => (
          <label className="mfield" key={f.name}>
            <span className="mlabel">{f.label}</span>
            {f.type === "select" ? (
              <span className="select">
                <select value={vals[f.name]} onChange={(e) => set(f.name, e.target.value)}>
                  {f.options.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
                <ChevronDown size={13} />
              </span>
            ) : f.type === "textarea" ? (
              <textarea rows={3} placeholder={f.placeholder} value={vals[f.name]} onChange={(e) => set(f.name, e.target.value)} />
            ) : f.type === "file" ? (
              <span className="input file-input">
                <span>{vals[f.name] || "Add file"}</span>
                <Plus size={13} />
                <input type="file" hidden onChange={(e) => set(f.name, e.target.files[0]?.name || "")} />
              </span>
            ) : (
              <input
                className="input"
                type={f.type || "text"}
                placeholder={f.placeholder}
                value={vals[f.name]}
                onChange={(e) => set(f.name, e.target.value)}
              />
            )}
            {errors[f.name] && <span className="field-error">{errors[f.name]}</span>}
          </label>
        ))}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={closeModal}>Cancel</button>
          <button type="submit" className="btn btn-primary">{submit}</button>
        </div>
      </form>
    </Frame>
  );
}

function Detail({ item, section }) {
  const { closeModal } = useApp();
  return (
    <Frame title={item.title} sub={section} footer={<button className="btn" onClick={closeModal}>Close</button>}>
      <div className="detail-status"><Badge s={item.status} /></div>
      <dl className="detail">
        <dt>Summary</dt>
        <dd>{metaOf(item)}</dd>
        {item.when && (<><dt>Received</dt><dd>{item.when}</dd></>)}
        {Object.entries(item.details || {}).map(([k, v]) => (
          <div key={k} className="detail-row"><dt>{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>
    </Frame>
  );
}

function Meeting({ id }) {
  const { data, patch, closeModal, toast } = useApp();
  const m = data.meetings.find((x) => x.id === id);
  if (!m) return null;
  const confirm = () => {
    patch("meetings", id, { attending: true, status: m.status === "Completed" ? m.status : "Confirmed" });
    toast(sampleOnly("Attendance confirmed."));
  };
  return (
    <Frame title={m.title} sub={`Organised by ${m.organiser}`} wide>
      <div className="chips">
        <span className="eyebrow">MEETING DETAILS</span>
        <Badge s={m.status} />
      </div>
      <dl className="detail">
        <div className="detail-row"><dt>Date</dt><dd>{m.date}</dd></div>
        <div className="detail-row"><dt>Time</dt><dd>{m.time}</dd></div>
        <div className="detail-row"><dt>Venue</dt><dd>{m.venue}</dd></div>
        <div className="detail-row"><dt>Agenda</dt><dd>{m.agenda}</dd></div>
      </dl>
      <div className="modal-actions">
        <button className="btn" onClick={closeModal}>Close</button>
        <button className="btn btn-primary" disabled={m.attending} onClick={confirm}>
          {m.attending ? "Attendance confirmed" : "Confirm attendance"}
        </button>
      </div>
    </Frame>
  );
}

function Calendar() {
  const { data, openModal, closeModal } = useApp();
  return (
    <Frame title="Meeting calendar" sub="All meetings relevant to your class." footer={<button className="btn" onClick={closeModal}>Close</button>}>
      <ul className="cal">
        {data.meetings.map((m) => (
          <li key={m.id}>
            <button className="cal-item" onClick={() => openModal("meeting", { id: m.id })}>
              <span><strong>{m.title}</strong><br /><span className="muted sm">{m.meta}</span></span>
              <Badge s={m.status} />
            </button>
          </li>
        ))}
      </ul>
    </Frame>
  );
}

export default function ModalHost() {
  const { modal, closeModal, logout } = useApp();
  const nav = useNavigate();

  useEffect(() => {
    if (!modal) return;
    const h = (e) => e.key === "Escape" && closeModal();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [modal, closeModal]);

  if (!modal) return null;
  const { type, props } = modal;

  if (type === "form") return <FormModal key={props.title} {...props} />;
  if (type === "detail") return <Detail {...props} />;
  if (type === "meeting") return <Meeting {...props} />;
  if (type === "calendar") return <Calendar />;
  if (type === "saved")
    return (
      <Frame
        title="Changes saved"
        sub="Your preferences have been saved for this prototype session."
        footer={<button className="btn btn-primary" onClick={closeModal}>Done</button>}
      />
    );
  if (type === "logout")
    return (
      <Frame
        title="Log out of the portal?"
        sub="You can cancel to return to your current page."
        footer={
          <>
            <button className="btn" onClick={closeModal}>Cancel</button>
            <button
              className="btn btn-danger"
              onClick={() => {
                closeModal();
                logout();
                nav("/logged-out");
              }}
            >
              Log out
            </button>
          </>
        }
      />
    );
  return null;
}
