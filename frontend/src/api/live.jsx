// Connecting a screen to the backend, for every portal: one fetch hook, one
// "loading / error / data" wrapper and the number formats the API uses (money
// is a string with two decimals, percentages may be null). A screen shows what
// the server returned or says why it cannot; it never falls back to sample data.
import { useCallback, useEffect, useState } from "react";
import { api, on } from "./client";
import { Info } from "lucide-react";
import { ErrorState, LoadingState } from "../ui/components";

// Short-lived cache for lists that every page of a portal header asks for
// (e.g. the principal's departments): shown at once, fetched again only when
// older than maxAge. Cleared when the session ends, so no other user sees it.
const cache = new Map();
on("session-ended", () => cache.clear());
export const clearApiCache = () => cache.clear();

/** GET path (+ query); path null = don't load yet. Returns { loading, error, data, reload }.
 *  opts.maxAge (ms): reuse a cached answer younger than this instead of fetching again. */
export function useApi(path, query, opts) {
  const key = path ? path + (query ? JSON.stringify(query) : "") : null;
  const maxAge = opts?.maxAge || 0;
  const hit = key && maxAge ? cache.get(key) : null;
  const fresh = hit && Date.now() - hit.at < maxAge;
  const [state, setState] = useState({ key, loading: !!path && !fresh, error: null, data: fresh ? hit.data : null });
  const load = useCallback((force) => {
    if (!path) { setState({ key, loading: false, error: null, data: null }); return undefined; }
    const c = maxAge && cache.get(key);
    if (force !== true && c && Date.now() - c.at < maxAge) { setState({ key, loading: false, error: null, data: c.data }); return undefined; }
    let alive = true;
    setState((s) => ({ ...s, key, loading: true, error: null }));
    api.get(path, query)
      .then((data) => { if (maxAge) cache.set(key, { at: Date.now(), data }); if (alive) setState({ key, loading: false, error: null, data }); })
      .catch((error) => alive && setState({ key, loading: false, error, data: null }));
    return () => { alive = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => load(), [load]);
  const reload = useCallback(() => load(true), [load]);
  // Until the effect runs for a new path, the state still belongs to the old
  // one: report it as loading so no screen reads data it did not ask for.
  if (state.key !== key) return fresh ? { loading: false, error: null, data: hit.data, reload } : { loading: !!path, error: null, data: null, reload };
  return { loading: state.loading, error: state.error, data: state.data, reload };
}

const errorTitle = (e) => (e?.status === 403 ? "Your account cannot see this." : e?.status === 404 ? "Not found." : "Could not load this.");

/** Loading / error first; children(data) once loaded. */
export function Live({ q, what = "Loading…", children }) {
  if (q.loading && !q.data) return <LoadingState label={what} />;
  if (q.error) return <ErrorState title={errorTitle(q.error)} error={q.error} onRetry={q.reload} />;
  if (q.data == null) return <LoadingState label={what} />;
  return children(q.data);
}

/** Money string or number -> "₹12,34,567" (lakh / crore grouping). */
export const inr = (v) => (v == null || v === "" ? "–"
  : `₹${Number(v).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`);

/** Short money: ₹4.82 Cr, ₹78.4 L, ₹12,500. */
export const inrShort = (v) => {
  if (v == null || v === "") return "–";
  const n = Number(v);
  if (Math.abs(n) >= 1e7) return `₹${(n / 1e7).toFixed(2).replace(/\.?0+$/, "")} Cr`;
  if (Math.abs(n) >= 1e5) return `₹${(n / 1e5).toFixed(1).replace(/\.0$/, "")} L`;
  return inr(n);
};

export const pct = (v) => (v == null ? "—" : `${Number(v).toFixed(1).replace(/\.0$/, "")}%`);

export const num = (v) => (v == null ? "—" : Number(v).toLocaleString("en-IN"));

export const fmtDate = (v) => {
  if (!v) return "–";
  const d = /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T00:00:00`) : new Date(v);
  return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};

/** Weighted average of rows[field] by rows[weight], ignoring nulls. */
export const weighted = (rows, field, weight) => {
  let s = 0; let w = 0;
  for (const r of rows || []) {
    if (r[field] == null) continue;
    const k = Number(r[weight]) || 0;
    s += Number(r[field]) * k; w += k;
  }
  return w ? s / w : null;
};

/** Shown above a live screen when the database has nothing for it yet, so zeros are not read as a fault. */
export const NoRecords = ({ children }) => <p className="ui-note" role="note"><Info size={18} aria-hidden /> <span>{children}</span></p>;
