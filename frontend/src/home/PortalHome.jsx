// Home page for the Admin and HOD portals in the shared layout (sidebar).
// The screens are moved over from unified-frontend one at a time in phase 3;
// until then the menu lists them, disabled, so the scope is visible.
// The session user, portal and roles shown here come from the server (GET /auth/me).
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Home, IdCard } from "lucide-react";
import AppLayout from "../ui/AppLayout";
import { Badge, Card, EmptyState, PageHead } from "../ui/components";
import { useApp } from "../store";

export default function PortalHome({ portal, sections }) {
  const { user, logout } = useApp();
  const nav = useNavigate();
  const [page, setPage] = useState("home");
  const roles = (user?.roles || []).map((r) => r.role + (r.departmentCode ? ` (${r.departmentCode})` : ""));
  const name = user?.fullName || user?.name || user?.username || "Signed in";
  const signOut = async () => { await logout(); nav("/logged-out", { replace: true }); };

  const all = [
    { title: null, items: [{ key: "home", label: "Home", icon: Home, active: page === "home", onSelect: () => setPage("home") }] },
    ...sections.map((s) => ({ title: s.title, items: s.items.map(([key, label, icon]) => ({ key, label, icon, disabled: true, tag: "Phase 3" })) })),
  ];
  const planned = sections.flatMap((s) => s.items.map(([key, label]) => ({ key, label, section: s.title })));

  return (
    <AppLayout
      portal={`${portal} Portal`}
      variant="sidebar"
      onHome={() => setPage("home")}
      sections={all}
      search={{
        placeholder: "Search screens",
        find: (q) => planned.filter((p) => p.label.toLowerCase().includes(q.toLowerCase()))
          .map((p) => ({ key: p.key, label: p.label, hint: `${p.section} · coming in phase 3` })),
      }}
      notifications={{ items: [] }}
      profile={{
        name,
        sub: `${portal} portal`,
        details: [["Login", user?.username || "–"], ["Portal", user?.portal || "–"], ["Roles", roles.join(", ") || "–"]],
        items: [{ key: "home", label: "Home", icon: IdCard, onSelect: () => setPage("home") }],
      }}
      onLogout={signOut}
    >
      <PageHead title={`Welcome, ${name}`} sub={`${portal} portal · the role and portal below come from the server`} />
      <div className="ui-grid">
        <Card title="Your session">
          <dl className="ui-dl">
            <dt>Login</dt><dd>{user?.username || "–"}</dd>
            <dt>Portal</dt><dd>{user?.portal || "–"}</dd>
            <dt>Roles</dt><dd>{roles.length ? roles.map((r) => <Badge key={r}>{r}</Badge>) : "–"}</dd>
          </dl>
        </Card>
        <Card title="Screens">
          <EmptyState title="Not moved over yet">
            The {portal} screens are moved over from the old frontend one at a time in phase 3.
            They are listed in the menu ({planned.length} items).
          </EmptyState>
        </Card>
      </div>
    </AppLayout>
  );
}
