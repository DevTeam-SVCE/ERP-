// Light / dark mode for the whole app. One shared value: the data-theme
// attribute on <html> (read by src/theme/theme.css), saved in localStorage.
// Every component that calls useTheme() sees the same mode.
import { useSyncExternalStore } from "react";

const KEY = "erp-theme";
const listeners = new Set();

const read = () => {
  try {
    const t = localStorage.getItem(KEY);
    return t === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
};

let current = read();
document.documentElement.setAttribute("data-theme", current);

export function setTheme(next) {
  current = next === "dark" ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", current);
  try {
    localStorage.setItem(KEY, current);
  } catch {
    /* private mode: keep it for this tab only */
  }
  listeners.forEach((l) => l());
}

export const getTheme = () => current;

export const toggleTheme = () => setTheme(current === "dark" ? "light" : "dark");

const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** [theme, toggle, set] */
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, () => current);
  return [theme, toggleTheme, setTheme];
}
