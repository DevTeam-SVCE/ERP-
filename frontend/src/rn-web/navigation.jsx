// @react-navigation/native for the moved screens, on top of react-router.
// Every old route name has one URL (see src/portals/*/routes.js); params travel
// in history state, so objects passed to navigate() keep working, and a reload
// keeps them (the browser keeps history state).
import { createContext, useContext, useEffect, useMemo } from "react";
import { useLocation, useNavigate } from "react-router-dom";

const Ctx = createContext(null);

/** Builds the `navigation` object for one portal: { toPath(name) -> url | null, onUnknown(name) }. */
export function useNavigationObject(table, current) {
  const go = useNavigate();
  const loc = useLocation();
  return useMemo(() => {
    const to = (name, params, replace) => {
      const path = table.toPath(name);
      if (!path) { table.onUnknown?.(name, params); return; }
      go(path, { replace, state: { params: params ?? null, from: loc.pathname } });
    };
    const nav = {
      navigate: (name, params) => {
        if (name && typeof name === "object") return to(name.name, name.params); // navigate({ name, params })
        return to(name, params);
      },
      push: (name, params) => to(name, params),
      replace: (name, params) => to(name, params, true),
      goBack: () => (window.history.length > 1 ? go(-1) : to(table.home)),
      canGoBack: () => window.history.length > 1,
      reset: (state) => {
        const r = state?.routes?.[state.index ?? state.routes.length - 1];
        to(r?.name || table.home, r?.params, true);
      },
      dispatch: (action) => {
        if (action?.type === "NAVIGATE") return to(action.payload?.name, action.payload?.params);
        if (action?.type === "GO_BACK") return nav.goBack();
        if (action?.type === "RESET") return nav.reset(action.payload);
        // DrawerActions.* : the shared layout owns the menu, nothing to do
      },
      setParams: (p) => go(loc.pathname + loc.search, { replace: true, state: { ...(loc.state || {}), params: { ...(loc.state?.params || {}), ...p } } }),
      setOptions: () => {},
      addListener: (event, fn) => {
        // screens remount on every URL change, so "focus" = now
        if (event === "focus") setTimeout(fn, 0);
        return () => {};
      },
      removeListener: () => {},
      isFocused: () => true,
      getParent: () => nav,
      getState: () => ({ index: 0, routes: [{ name: current?.name, params: current?.params }] }),
      openDrawer: () => {},
      closeDrawer: () => {},
      toggleDrawer: () => {},
    };
    return nav;
  }, [go, loc, table, current]);
}

export function NavigationProvider({ navigation, route, children }) {
  const value = useMemo(() => ({ navigation, route }), [navigation, route]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useNavigation = () => useContext(Ctx)?.navigation;
export const useRoute = () => useContext(Ctx)?.route ?? { name: "", params: {} };
export const useIsFocused = () => true;
// screens remount on every URL change, so a focus effect is a mount effect
export function useFocusEffect(effect) {
  useEffect(() => effect(), [effect]);
}

export const DrawerActions = {
  openDrawer: () => ({ type: "OPEN_DRAWER" }),
  closeDrawer: () => ({ type: "CLOSE_DRAWER" }),
  toggleDrawer: () => ({ type: "TOGGLE_DRAWER" }),
};
export const CommonActions = {
  navigate: (name, params) => ({ type: "NAVIGATE", payload: typeof name === "object" ? name : { name, params } }),
  goBack: () => ({ type: "GO_BACK" }),
  reset: (payload) => ({ type: "RESET", payload }),
};
export const StackActions = { replace: (name, params) => ({ type: "NAVIGATE", payload: { name, params } }) };

/** The old code calls ref.navigate / ref.reset from outside React; the portal sets ref.current. */
export function createNavigationContainerRef() {
  const ref = {
    current: null,
    isReady: () => !!ref.current,
    navigate: (...a) => ref.current?.navigate(...a),
    reset: (...a) => ref.current?.reset(...a),
    dispatch: (...a) => ref.current?.dispatch(...a),
    goBack: () => ref.current?.goBack(),
    getCurrentRoute: () => null,
  };
  return ref;
}
export const NavigationContainer = ({ children }) => children;
