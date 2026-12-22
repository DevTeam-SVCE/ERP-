// Helpers that turn route lists into AppLayout items.
import { useLocation, useNavigate } from "react-router-dom";

/**
 * routes: [{ to, label, short?, icon, end?, also?: [paths that also mark it active], tag?, disabled? }]
 * Returns AppLayout items whose `active` follows the current URL.
 */
export function useRouteItems(routes) {
  const { pathname } = useLocation();
  const nav = useNavigate();
  const on = (r) => {
    if (r.end) return pathname === r.to;
    if (r.also?.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return true;
    return pathname === r.to || pathname.startsWith(`${r.to}/`);
  };
  return routes.map((r) => ({
    key: r.to || r.label, label: r.label, short: r.short, icon: r.icon, tag: r.tag, disabled: r.disabled, danger: r.danger,
    active: r.to ? on(r) : false,
    onSelect: r.onSelect || (() => nav(r.to)),
  }));
}

/** Simple search over pages: list = [{ label, to | onSelect, hint? }] */
export function pageSearch(list, go) {
  return (q) => {
    const t = q.toLowerCase();
    return list
      .filter((p) => `${p.label} ${p.hint || ""}`.toLowerCase().includes(t))
      .map((p) => ({ key: p.to || p.label, label: p.label, hint: p.hint || "Page", onSelect: p.onSelect || (() => go(p.to)) }));
  };
}
