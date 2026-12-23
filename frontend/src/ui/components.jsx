// Shared components for every portal. Styles: src/ui/ui.css (theme tokens only).
import { useEffect, useId, useRef, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronLeft, ChevronRight, Inbox, X } from "lucide-react";

const cx = (...c) => c.filter(Boolean).join(" ");

/* ------------------------------------------------------------ Button */
/** variant: "default" | "primary" | "danger" | "ghost"; size: "md" | "sm" */
export function Button({ variant = "default", size = "md", block, icon: Icon, className, children, type = "button", ...rest }) {
  return (
    <button type={type} className={cx("ui-btn", variant !== "default" && variant, size === "sm" && "sm", block && "block", className)} {...rest}>
      {Icon && <Icon size={size === "sm" ? 14 : 16} aria-hidden="true" />}
      {children}
    </button>
  );
}

/* ------------------------------------------------------------ Form fields */
export function Field({ label, hint, error, htmlFor, children, className }) {
  return (
    <div className={cx("ui-field", className)}>
      {label && <label className="ui-field-label" htmlFor={htmlFor}>{label}</label>}
      {children}
      {error ? <span className="ui-field-error" role="alert">{error}</span> : hint && <span className="ui-field-hint">{hint}</span>}
    </div>
  );
}

export function Input({ label, hint, error, id, className, ...rest }) {
  const auto = useId();
  const fid = id || auto;
  return (
    <Field label={label} hint={hint} error={error} htmlFor={fid} className={className}>
      <input id={fid} className="ui-input" aria-invalid={!!error || undefined} {...rest} />
    </Field>
  );
}

export function Textarea({ label, hint, error, id, className, ...rest }) {
  const auto = useId();
  const fid = id || auto;
  return (
    <Field label={label} hint={hint} error={error} htmlFor={fid} className={className}>
      <textarea id={fid} className="ui-textarea" aria-invalid={!!error || undefined} {...rest} />
    </Field>
  );
}

/** options: [{ value, label }] or plain strings */
export function Select({ label, hint, error, id, options = [], placeholder, className, ...rest }) {
  const auto = useId();
  const fid = id || auto;
  return (
    <Field label={label} hint={hint} error={error} htmlFor={fid} className={className}>
      <span className="ui-select">
        <select id={fid} aria-invalid={!!error || undefined} {...rest}>
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((o) => {
            const opt = typeof o === "object" ? o : { value: o, label: o };
            return <option key={opt.value} value={opt.value} disabled={opt.disabled}>{opt.label}</option>;
          })}
        </select>
        <ChevronDown size={16} aria-hidden="true" />
      </span>
    </Field>
  );
}

/* ------------------------------------------------------------ Card, stat, badge */
export function Card({ title, sub, action, className, children, ...rest }) {
  return (
    <section className={cx("ui-card", className)} {...rest}>
      {(title || action) && (
        <div className="ui-card-head">
          <div>
            {title && <h2>{title}</h2>}
            {sub && <p>{sub}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** tone: undefined | "ok" | "warn" | "danger" */
// One stat-card style for every portal. `sample`: shows the small "Sample data" badge.
export function StatCard({ label, value, note, icon: Icon, tone, onClick, active, sample }) {
  const body = (
    <>
      <span className="ui-stat-label">{Icon && <Icon size={16} aria-hidden="true" />}{label}{sample && <SampleTag />}</span>
      <span className="ui-stat-value">{value}</span>
      {note && <span className="ui-stat-note">{note}</span>}
    </>
  );
  return onClick
    ? <button type="button" className={cx("ui-card ui-stat", tone, active && "on")} aria-pressed={active ?? undefined} onClick={onClick} style={{ textAlign: "left" }}>{body}</button>
    : <section className={cx("ui-card ui-stat", tone)}>{body}</section>;
}

export const Badge = ({ tone, children }) => <span className={cx("ui-badge", tone)}>{children}</span>;

/** The label for screens that are not connected to the backend yet. */
export const SampleTag = () => <span className="ui-tag" title="Not connected to the backend yet">Sample data</span>;
export function SampleBanner({ children = "This screen is not connected to the backend yet. Nothing here is real data." }) {
  return <div className="ui-sample" role="note"><SampleTag /><span>{children}</span></div>;
}

// Page title for every portal: accent line, title, short subtitle, actions on the right.
// `sample`: the page is not connected to the backend (shows the small badge).
export function PageHead({ title, sub, actions, eyebrow, sample }) {
  return (
    <div className="ui-page-head">
      <div className="ui-page-title">
        {eyebrow && <p className="ui-page-eyebrow">{eyebrow}</p>}
        <h1>{title}{sample && <SampleTag />}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {actions && <div className="ui-page-actions">{actions}</div>}
    </div>
  );
}

export function Tabs({ tabs, value, onChange, label = "Tabs" }) {
  return (
    <div className="ui-tabs" role="tablist" aria-label={label}>
      {tabs.map((t) => (
        <button key={t.value} type="button" role="tab" aria-selected={t.value === value} onClick={() => onChange(t.value)}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------ Table */
/**
 * columns: [{ key, label, render?(row), num? }]
 * rows: array; rowKey(row) gives the key. empty: text when there are no rows.
 */
export function Table({ columns, rows, rowKey = (r, i) => r.id ?? i, empty = "Nothing to show.", caption }) {
  if (!rows?.length) return <EmptyState title={empty} />;
  return (
    <div className="ui-table-wrap">
      <table className="ui-table">
        {caption && <caption className="ui-muted" style={{ textAlign: "left", padding: "8px 12px" }}>{caption}</caption>}
        <thead>
          <tr>{columns.map((c) => <th key={c.key} className={c.num ? "num" : undefined} scope="col">{c.label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={rowKey(r, i)}>
              {columns.map((c) => <td key={c.key} className={c.num ? "num" : undefined}>{c.render ? c.render(r) : r[c.key]}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ------------------------------------------------------------ Pagination */
export function Pagination({ page, pageSize, total, onPage }) {
  const pages = Math.max(1, Math.ceil((total || 0) / pageSize));
  const from = total ? (page - 1) * pageSize + 1 : 0;
  const to = Math.min(total || 0, page * pageSize);
  return (
    <nav className="ui-pager" aria-label="Pages">
      <span>{from}–{to} of {total}</span>
      <span className="ui-pager-btns">
        <Button size="sm" icon={ChevronLeft} disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">Prev</Button>
        <span style={{ alignSelf: "center" }}>Page {page} of {pages}</span>
        <Button size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page">Next <ChevronRight size={14} aria-hidden="true" /></Button>
      </span>
    </nav>
  );
}

/* ------------------------------------------------------------ Modal */
export function Modal({ title, onClose, children, actions, wide, label }) {
  const ref = useRef(null);
  useEffect(() => {
    const prev = document.activeElement;
    ref.current?.focus();
    const onKey = (e) => e.key === "Escape" && onClose?.();
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); prev?.focus?.(); };
  }, [onClose]);
  return (
    <div className="ui-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div ref={ref} tabIndex={-1} className={cx("ui-modal", wide && "wide")} role="dialog" aria-modal="true" aria-label={label || (typeof title === "string" ? title : undefined)}>
        {(title || onClose) && (
          <div className="ui-modal-head">
            {title && <h2>{title}</h2>}
            {onClose && <button type="button" className="ui-icon-btn" onClick={onClose} aria-label="Close"><X size={16} /></button>}
          </div>
        )}
        {children}
        {actions && <div className="ui-modal-actions">{actions}</div>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------ Toast */
export const Toast = ({ message }) => (message ? <div className="ui-toast" role="status">{message}</div> : null);

/** [message, show(text)]: the message clears itself after `ms`. */
export function useToast(ms = 2600) {
  const [msg, setMsg] = useState("");
  useEffect(() => {
    if (!msg) return undefined;
    const t = setTimeout(() => setMsg(""), ms);
    return () => clearTimeout(t);
  }, [msg, ms]);
  return [msg, setMsg];
}

/* ------------------------------------------------------------ States */
export function LoadingState({ label = "Loading…" }) {
  return <div className="ui-state" role="status" aria-live="polite"><span className="ui-spinner" aria-hidden="true" />{label}</div>;
}

export function EmptyState({ title = "Nothing here yet.", children, icon: Icon = Inbox }) {
  return (
    <div className="ui-state">
      <Icon size={22} aria-hidden="true" />
      <strong>{title}</strong>
      {children}
    </div>
  );
}

/** error: an Error / ApiError (shows its message and request id) or a string. */
export function ErrorState({ error, onRetry, title = "Something went wrong." }) {
  const message = typeof error === "string" ? error : error?.message;
  const rid = typeof error === "object" ? error?.requestId : null;
  return (
    <div className="ui-state error" role="alert">
      <AlertTriangle size={22} aria-hidden="true" />
      <strong>{title}</strong>
      {message && <span>{message}</span>}
      {rid && <small>Request id: {rid}</small>}
      {onRetry && <Button size="sm" onClick={onRetry}>Try again</Button>}
    </div>
  );
}

export const initials = (name = "") =>
  name.replace(/^(Dr|Prof|Mr|Ms|Mrs)\.?\s+/i, "").replace(/[^\p{L}\s]/gu, " ").split(/\s+/).filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "?";

/** Toast text for an action on a sample screen: says plainly that nothing reached the server. */
export const sampleOnly = (msg) => `${String(msg).replace(/\.$/, "")}. Sample only: nothing was saved.`;
