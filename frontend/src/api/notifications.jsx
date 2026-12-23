// The signed-in student's (or CR's) notifications from the backend:
// GET /student/notifications, POST /student/notifications/read.
// Used by the student and CR portals for the bell and the notifications page.
import { useCallback } from "react";
import { Bell } from "lucide-react";
import { api } from "./client";
import { useApi, fmtDate } from "./live";

export function useNotifications(pageSize = 50) {
  const q = useApi("/student/notifications", { pageSize }, { maxAge: 30000 });
  const items = q.data || [];
  const unread = items.filter((n) => !n.read).length;
  const markAll = useCallback(async () => {
    if (!unread) return;
    await api.post("/student/notifications/read", { all: true });
    q.reload();
  }, [unread, q]);
  const markOne = useCallback(async (id) => {
    await api.post("/student/notifications/read", { ids: [id] });
    q.reload();
  }, [q]);
  return { ...q, items, unread, markAll, markOne };
}

/** Bell props for ui/AppLayout: the latest notifications, newest first. */
export function bellProps(n, open) {
  return {
    unread: n.unread,
    onMarkAll: n.markAll,
    footer: { label: "View all notifications", onSelect: open },
    items: n.items.slice(0, 8).map((x) => ({
      key: x.id, title: x.title, text: x.message, when: fmtDate(x.createdAt), unread: !x.read,
      onSelect: () => { if (!x.read) n.markOne(x.id); open(); },
    })),
  };
}

/** The full list, with mark-as-read. */
export function NotificationList({ n }) {
  if (n.loading && !n.data) return <p className="muted pad">Loading notifications…</p>;
  if (n.error) return <p className="muted pad">Could not load notifications. <button className="link" onClick={n.reload}>Try again</button></p>;
  return (
    <>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 8 }}>
        <small className="muted">{n.unread ? `${n.unread} unread` : "All read"}</small>
        {n.unread > 0 && <button className="link" onClick={n.markAll}>Mark all as read</button>}
      </div>
      <ul className="rows">
        {n.items.map((x) => (
          <li key={x.id}>
            <div className="row" style={{ gap: 10, alignItems: "flex-start" }}>
              <Bell size={16} style={{ opacity: x.read ? 0.4 : 1, marginTop: 2 }} />
              <span style={{ flex: 1 }}>
                <strong style={{ fontWeight: x.read ? 500 : 700 }}>{x.title}</strong>
                <small>{x.message}{x.createdAt ? ` · ${fmtDate(x.createdAt)}` : ""}</small>
              </span>
              {!x.read && <button className="link" onClick={() => n.markOne(x.id)}>Mark read</button>}
            </div>
          </li>
        ))}
        {!n.items.length && <li className="muted pad">No notifications yet.</li>}
      </ul>
    </>
  );
}
