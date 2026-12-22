// Resolves a theme token string such as "var(--card)" to its current value
// from src/theme/theme.css (light or dark); other values pass through.
export function resolveVar(v) {
  if (typeof v !== "string" || !v.trim().startsWith("var(")) return v;
  const name = v.trim().slice(4, -1).split(",")[0].trim();
  const out = typeof document === "undefined" ? "" : getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return out || "transparent";
}
