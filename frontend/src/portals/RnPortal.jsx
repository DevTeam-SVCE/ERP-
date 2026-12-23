// Host for the Admin, HOD and Faculty screens moved from unified-frontend
// (React Native code in src/rn, running on react-native-web).
//
// - The shared layout (src/ui/AppLayout) draws the header and the sidebar;
//   each portal passes its menu (portals/<portal>/config.js).
// - Every old navigator route name has one URL: /<portal>/<path>. The
//   `navigation` and `route` props the screens expect come from
//   src/rn-web/navigation.jsx (params travel in history state).
// - React Query, react-native-paper and safe-area providers are set up once
//   per portal, as the old portal shells did.
import { Component, useMemo, useState } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PaperProvider } from "react-native-paper";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { View } from "react-native";
import AppLayout from "../ui/AppLayout";
import { ErrorState, SampleBanner } from "../ui/components";
import { useApp } from "../store";
import { useTheme } from "../theme";
import { NavigationProvider, useNavigationObject } from "../rn-web/navigation";
import { paperIcon } from "../rn-web/icons";
import "./rn-portal.css";

const makeQueryClient = () => new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000, refetchOnWindowFocus: false } } });

class ScreenBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error) { console.error("[screen]", this.props.name, error); }
  render() {
    if (this.state.error) return <ErrorState title={`${this.props.name} could not be shown`} error={String(this.state.error?.message || this.state.error)} />;
    return this.props.children;
  }
}

function Screen({ def, table }) {
  const loc = useLocation();
  const route = useMemo(() => ({ key: loc.key, name: def.name, params: { ...(def.initialParams || {}), ...(loc.state?.params || {}) } }), [loc.key, loc.state, def]);
  const navigation = useNavigationObject(table, route);
  const C = def.component;
  return (
    <NavigationProvider navigation={navigation} route={route}>
      <ScreenBoundary name={def.title || def.name} key={loc.key}>
        {def.sample && <div className="rn-sample"><SampleBanner>{def.sample}</SampleBanner></div>}
        <View style={{ flex: 1, minHeight: "100%" }}>
          <C navigation={navigation} route={route} />
        </View>
      </ScreenBoundary>
    </NavigationProvider>
  );
}

/**
 * @param {object} p
 * @param {string} p.portal       portal label ("Admin")
 * @param {string} p.base         URL base ("/admin")
 * @param {Array}  p.screens      [{ name, path, component, title, initialParams?, sample? }]
 * @param {Array}  p.sections     sidebar: [{ title, items: [{ name, label, icon, also?: [names] }] }]
 * @param {string} p.home         route name of the home screen
 * @param {Function} p.Providers  the old portal's own context providers ({children})
 * @param {object} p.paperTheme   { light, dark } react-native-paper themes
 * @param {Function} [p.Bridge]   wraps the screens inside Providers ({children}): puts the session into the
 *                                old contexts and renders children once it is there
 * @param {object} [p.profileExtra] extra profile details
 * @param {string[]} [p.main]     bottom-toolbar layout: the route names of the 4 main items; every other
 *                                item of `sections` goes under "More", grouped by its section title.
 *                                Without `main` the portal keeps the sidebar.
 */
const BridgeOrPass = ({ Bridge, children }) => (Bridge ? <Bridge>{children}</Bridge> : children);

export default function RnPortal({ portal, base, screens, sections, home, Providers, paperTheme, Bridge, onSignOut, main }) {
  const nav = useNavigate();
  const loc = useLocation();
  const { user } = useApp();
  const [mode] = useTheme();
  const [queryClient] = useState(makeQueryClient);

  const table = useMemo(() => {
    const byName = new Map(screens.map((s) => [s.name, s]));
    return {
      home,
      toPath: (name) => (byName.has(name) ? `${base}/${byName.get(name).path}`.replace(/\/$/, "") : null),
      onUnknown: (name) => console.warn(`[${portal}] no screen for route "${name}"`),
    };
  }, [screens, base, home, portal]);

  const here = loc.pathname.replace(/\/$/, "");
  const current = screens.find((s) => `${base}/${s.path}`.replace(/\/$/, "") === here);
  const menu = sections.map((sec) => ({
    title: sec.title,
    items: sec.items.map((it) => ({
      key: it.name,
      label: it.label,
      short: it.short,
      icon: it.icon,
      tag: it.tag,
      active: !!current && (current.name === it.name || (it.also || []).includes(current.name)),
      onSelect: () => nav(table.toPath(it.name)),
    })),
  }));
  const flat = sections.flatMap((s) => s.items.map((it) => ({ ...it, section: s.title })));

  // Bottom toolbar: the main items in the order given, the rest in "More" by section.
  const items = menu.flatMap((s) => s.items);
  const tabs = main ? main.map((n) => items.find((it) => it.key === n)).filter(Boolean) : [];
  const moreGroups = main
    ? menu.map((s) => ({ title: s.title || "More", items: s.items.filter((it) => !main.includes(it.key)) })).filter((g) => g.items.length)
    : [];

  const roles = (user?.roles || []).map((r) => r.role + (r.departmentCode ? ` (${r.departmentCode})` : ""));
  const theme = mode === "dark" ? paperTheme.dark : paperTheme.light;

  return (
    <AppLayout
      portal={`${portal} Portal`}
      variant={main ? "tabs" : "sidebar"}
      onHome={() => nav(table.toPath(home))}
      sections={menu}
      nav={tabs}
      more={moreGroups}
      search={{
        placeholder: "Search screens",
        find: (q) => flat.filter((it) => it.label.toLowerCase().includes(q.toLowerCase()))
          .map((it) => ({ key: it.name, label: it.label, hint: it.section || portal, onSelect: () => nav(table.toPath(it.name)) })),
      }}
      notifications={{ items: [] }}
      profile={{
        name: user?.name || user?.username || "Signed in",
        sub: `${portal} portal`,
        details: [["Username", user?.username || "–"], ["Portal", user?.portal || "–"], ["Roles", roles.join(", ") || "–"]],
        items: [],
      }}
      onLogout={onSignOut}
    >
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <Providers>
            {/* key: rebuild Paper's computed shades when light / dark changes */}
            <PaperProvider key={mode} theme={theme} settings={{ icon: paperIcon }}>
              <BridgeOrPass Bridge={Bridge}>
                <div className="rn-host">
                  <Routes>
                    <Route index element={<Navigate to={table.toPath(home)} replace />} />
                    {screens.map((s) => <Route key={s.name} path={s.path} element={<Screen def={s} table={table} />} />)}
                    <Route path="*" element={<Navigate to={table.toPath(home)} replace />} />
                  </Routes>
                </div>
              </BridgeOrPass>
            </PaperProvider>
          </Providers>
        </QueryClientProvider>
      </SafeAreaProvider>
    </AppLayout>
  );
}
