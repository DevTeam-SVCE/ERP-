// One layout for every portal: header (logo, portal name, search, theme
// switch, notifications, profile) and navigation. A portal only supplies its
// menu, its search results, its notifications and its profile menu.
//
//   variant "tabs"    bottom navigation bar: `nav` items, the rest under "More"
//   variant "sidebar" left sidebar with `sections` (drawer on narrow screens)
//
// Item: { key, label, short?, icon, active?, onSelect, disabled?, tag?, danger? }
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { Bell, ChevronDown, ChevronRight, LogOut, Menu, Moon, MoreHorizontal, Search, Sun, X } from "lucide-react";
import { useTheme } from "../theme";
import { initials, SampleTag } from "./components";
import shield from "../assets/svce-shield.png";

const COLLEGE = "Sri Venkateshwara College of Engineering";

function useEscape(fn) {
  useEffect(() => {
    const h = (e) => e.key === "Escape" && fn();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [fn]);
}

function SearchBox({ search, onDone }) {
  const [q, setQ] = useState("");
  const ref = useRef(null);
  useEffect(() => {
    const h = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); ref.current?.focus(); }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);
  const results = useMemo(() => (q.trim() ? (search.find(q.trim()) || []).slice(0, 8) : []), [q, search]);
  const pick = (r) => { setQ(""); onDone(); r.onSelect(); };
  return (
    <div className="ui-search" role="search">
      <Search size={15} aria-hidden="true" />
      <input
        ref={ref}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && results[0]) pick(results[0]); if (e.key === "Escape") setQ(""); }}
        placeholder={search.placeholder || "Search"}
        aria-label={search.placeholder || "Search"}
      />
      <kbd>Ctrl K</kbd>
      {q.trim() && (
        <div className="ui-pop ui-results" role="listbox">
          {results.length === 0
            ? <p className="ui-muted" style={{ margin: 0, padding: 10, fontSize: 13 }}>No matches for “{q}”.</p>
            : results.map((r) => (
              <button key={r.key} type="button" role="option" aria-selected="false" className="ui-list-btn" onClick={() => pick(r)}>
                <span>{r.label}</span>{r.hint && <small>{r.hint}</small>}
              </button>
            ))}
        </div>
      )}
    </div>
  );
}

function NotificationsPanel({ n, close }) {
  return (
    <div className="ui-pop ui-panel" role="dialog" aria-label={n.title || "Notifications"}>
      <div className="ui-panel-head">
        <div>
          <h2>{n.title || "Notifications"} {n.sample && <SampleTag />}</h2>
          <p className="ui-muted" style={{ fontSize: 12 }}>{n.unread ? `${n.unread} unread` : "All caught up"}</p>
        </div>
        <button type="button" className="ui-icon-btn" onClick={close} aria-label="Close"><X size={15} /></button>
      </div>
      {n.items.length === 0 ? <p className="ui-muted" style={{ fontSize: 13 }}>No notifications.</p> : (
        <ul className="ui-notif">
          {n.items.map((it) => (
            <li key={it.key}>
              <button type="button" onClick={() => { close(); it.onSelect?.(); }}>
                <i className={`ui-dot ${it.unread ? "" : "read"}`} aria-hidden="true" />
                <span>
                  <strong>{it.title}</strong>
                  {it.text && <small>{it.text}</small>}
                  {it.when && <small>{it.when}</small>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {(n.onMarkAll || n.footer) && <hr className="ui-sep" />}
      {n.onMarkAll && <button type="button" className="ui-list-btn" onClick={n.onMarkAll}>Mark all as read</button>}
      {n.footer && <button type="button" className="ui-list-btn" onClick={() => { close(); n.footer.onSelect(); }}>{n.footer.label}<ChevronRight size={14} /></button>}
    </div>
  );
}

function ProfilePanel({ p, close, onLogout }) {
  return (
    <div className="ui-pop ui-panel" role="menu" aria-label="Profile menu">
      <div className="ui-me">
        <span className="ui-avatar lg">{p.photo ? <img src={p.photo} alt="" /> : initials(p.name)}</span>
        <span><strong>{p.name}</strong>{p.sub && <small>{p.sub}</small>}</span>
      </div>
      {p.details?.length > 0 && (
        <dl className="ui-dl">
          {p.details.map(([k, v]) => <FragmentPair key={k} k={k} v={v} />)}
        </dl>
      )}
      {p.note && <p className="ui-muted" style={{ fontSize: 12, margin: "0 0 8px" }}>{p.note}</p>}
      {(p.items || []).map((it) => (
        <button key={it.key} type="button" role="menuitem" className={`ui-list-btn ${it.danger ? "danger" : ""}`} onClick={() => { close(); it.onSelect(); }}>
          <span className="ui-label">{it.icon && <it.icon size={15} aria-hidden="true" />}{it.label}</span>
          <ChevronRight size={14} aria-hidden="true" />
        </button>
      ))}
      {onLogout && (
        <>
          <hr className="ui-sep" />
          <button type="button" role="menuitem" className="ui-list-btn danger" onClick={() => { close(); onLogout(); }}>
            <span className="ui-label"><LogOut size={15} aria-hidden="true" />Log out</span>
          </button>
        </>
      )}
    </div>
  );
}
const FragmentPair = ({ k, v }) => (<><dt>{k}</dt><dd>{v || "—"}</dd></>);

// `more` is a flat item list or groups: [{ title, items }]. "More" shows as
// active while the current screen is one of its items (or `moreActive`).
function TabsNav({ nav, more, moreActive }) {
  const [open, setOpen] = useState(false);
  const moreBtn = useRef(null);
  const panel = useRef(null);
  const groups = more?.length && more[0]?.items ? more : [{ title: null, items: more || [] }];
  const flat = groups.flatMap((g) => g.items);
  const onMore = moreActive ?? flat.some((it) => it.active);
  const close = (refocus) => { setOpen(false); if (refocus) moreBtn.current?.focus(); };
  const { pathname } = useLocation();
  useEffect(() => { setOpen(false); }, [pathname]); // also closes on back / forward

  useEffect(() => {
    if (!open) return undefined;
    const first = panel.current?.querySelector(".ui-list-btn.active, .ui-list-btn:not(:disabled)");
    first?.focus();
    const h = (e) => { if (e.key === "Escape") close(true); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open]);

  // Up / Down / Home / End move between the panel's items.
  const onPanelKey = (e) => {
    const items = [...(panel.current?.querySelectorAll(".ui-list-btn:not(:disabled)") || [])];
    const i = items.indexOf(document.activeElement);
    const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 }[e.key];
    if (to === undefined || !items.length) return;
    e.preventDefault();
    items[(to + items.length) % items.length].focus();
  };

  return (
    <>
      <nav className="ui-tabs-nav" aria-label="Main">
        {nav.map((it) => (
          <button key={it.key} type="button" className={`ui-tab ${it.active && !open ? "active" : ""}`} aria-current={it.active ? "page" : undefined}
            onClick={() => { close(); it.onSelect(); }} title={it.label}>
            {it.icon && <it.icon size={19} aria-hidden="true" />}<span>{it.short || it.label}</span>
          </button>
        ))}
        {flat.length > 0 && (
          <button ref={moreBtn} type="button" className={`ui-tab ${onMore || open ? "active" : ""}`} aria-expanded={open} aria-haspopup="true"
            aria-current={onMore ? "page" : undefined} onClick={() => setOpen(!open)}>
            <MoreHorizontal size={19} aria-hidden="true" /><span>More</span>
          </button>
        )}
      </nav>
      {open && (
        <>
          <div className="ui-away" onClick={() => close()} />
          <div ref={panel} className="ui-pop ui-more" role="dialog" aria-label="More screens" onKeyDown={onPanelKey}>
            <div className="ui-more-head">
              <span>More</span>
              <button type="button" className="ui-icon-btn sm" onClick={() => close(true)} aria-label="Close"><X size={14} /></button>
            </div>
            <div className="ui-more-groups">
              {groups.map((g) => (
                <div key={g.title || "all"} className="ui-more-group" role="group" aria-label={g.title || "Screens"}>
                  {g.title && <p className="ui-more-title">{g.title}</p>}
                  {g.items.map((it) => (
                    <button key={it.key} type="button" disabled={it.disabled} aria-current={it.active ? "page" : undefined}
                      className={`ui-list-btn ${it.active ? "active" : ""} ${it.danger ? "danger" : ""}`}
                      onClick={() => { close(); it.onSelect(); }}>
                      <span className="ui-label">{it.icon && <span className="ui-ico"><it.icon size={15} aria-hidden="true" /></span>}{it.label}</span>
                      {it.tag && <span className="ui-tag">{it.tag}</span>}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </>
  );
}

function Sidebar({ sections, open, close }) {
  return (
    <>
      {open && <div className="ui-scrim" onClick={close} />}
      <aside className={`ui-sidebar ${open ? "open" : ""}`} aria-label="Main">
        {sections.map((s) => (
          <div key={s.title || s.items[0]?.key} className="ui-side-group">
            {s.title && <p className="ui-side-title">{s.title}</p>}
            {s.items.map((it) => (
              <button key={it.key} type="button" disabled={it.disabled} aria-current={it.active ? "page" : undefined}
                className={`ui-side-item ${it.active ? "active" : ""}`} onClick={() => { close(); it.onSelect?.(); }}>
                {it.icon && <it.icon size={16} aria-hidden="true" />}{it.label}
                {it.tag && <span className="ui-tag">{it.tag}</span>}
              </button>
            ))}
          </div>
        ))}
      </aside>
    </>
  );
}

export default function AppLayout({
  portal, onHome, variant = "tabs", nav = [], more = [], moreActive, sections = [],
  search, notifications, profile, onLogout, banner, footer, children,
}) {
  const [theme, toggleTheme] = useTheme();
  const [panel, setPanel] = useState(null); // "n" | "p" | null
  const [drawer, setDrawer] = useState(false);
  const closeAll = () => { setPanel(null); setDrawer(false); };
  useEscape(() => closeAll());
  const sidebar = variant === "sidebar";

  return (
    <div className={`ui-app ${sidebar ? "has-sidebar" : "has-tabs"}`}>
      <header className="ui-header">
        {sidebar && (
          <button type="button" className="ui-icon-btn ui-burger" onClick={() => setDrawer(true)} aria-label="Open menu" aria-expanded={drawer}>
            <Menu size={18} />
          </button>
        )}
        <button type="button" className="ui-brand" onClick={onHome} aria-label={`${portal}: home`}>
          <img src={shield} alt="" />
          <span className="ui-brand-text">
            <strong>{COLLEGE}</strong>
            <b className="ui-brand-short">SVCE</b>
            <span>{portal}</span>
          </span>
        </button>

        {search && <SearchBox search={search} onDone={closeAll} />}

        <button type="button" className="ui-icon-btn" onClick={toggleTheme} aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"} title={theme === "dark" ? "Light mode" : "Dark mode"}>
          {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
        </button>

        {notifications && (
          <button type="button" className="ui-icon-btn" onClick={() => setPanel(panel === "n" ? null : "n")} aria-label={`${notifications.title || "Notifications"}${notifications.unread ? `, ${notifications.unread} unread` : ""}`} aria-expanded={panel === "n"}>
            <Bell size={17} />
            {notifications.unread > 0 && <span className="ui-count">{notifications.unread > 99 ? "99+" : notifications.unread}</span>}
          </button>
        )}

        {profile && (
          <button type="button" className="ui-chip" onClick={() => setPanel(panel === "p" ? null : "p")} aria-label="Profile menu" aria-expanded={panel === "p"}>
            <span className="ui-avatar">{profile.photo ? <img src={profile.photo} alt="" /> : initials(profile.name)}</span>
            <span className="ui-who"><strong>{profile.name}</strong>{profile.sub && <small>{profile.sub}</small>}</span>
            <ChevronDown size={14} aria-hidden="true" />
          </button>
        )}

        {panel && <div className="ui-away" onClick={() => setPanel(null)} />}
        {panel === "n" && notifications && <NotificationsPanel n={notifications} close={() => setPanel(null)} />}
        {panel === "p" && profile && <ProfilePanel p={profile} close={() => setPanel(null)} onLogout={onLogout} />}
      </header>

      <div className="ui-body">
        {sidebar && <Sidebar sections={sections} open={drawer} close={() => setDrawer(false)} />}
        <main className="ui-main" id="main">
          {banner}
          {children}
        </main>
      </div>
      {footer && <footer className="ui-foot">{footer}</footer>}
      {!sidebar && <TabsNav nav={nav} more={more} moreActive={moreActive} />}
    </div>
  );
}
