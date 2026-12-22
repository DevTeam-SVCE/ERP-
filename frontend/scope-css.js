// Build-time PostCSS plugin.
// The CR, Lab Technician and Login stylesheets use short, common class names (.card, .btn, .app ...).
// Other portals use the same names, so we scope these under `.erp` (zero specificity via :where)
// to keep the portals from affecting each other.
const FILES = /\/src\/(app\.css|LoginPage\.css|lab\/lab\.css|faculty\/fac\.css)(\?.*)?$/;
const P = ":where(.erp)";

// Student, Principal, Dean and MD portals: every selector gets .sp / .pp / .dp / .mp so shared names such as
// .card and .btn cannot clash with other portals. :root / html / body rules become the wrapper itself.
const PORTAL_PREFIX = { student: ".sp", principal: ".pp", dean: ".dp", md: ".mp" };
const portalPrefix = (file) => {
  const m = file.match(/\/src\/(student|principal|dean|md)\//);
  return m ? PORTAL_PREFIX[m[1]] : null;
};
const scopePortal = (sel, prefix) => {
  const s = sel.trim();
  if (s.startsWith(":root")) return s.replace(":root", prefix);
  if (/^(html|body|#root)$/.test(s)) return prefix;
  if (s.startsWith("[data-theme")) return prefix + s;
  return `${prefix} ${s}`;
};

export default function scopeCss() {
  return {
    postcssPlugin: "scope-erp-css",
    Once(root) {
      const file = (root.source?.input?.file || "").replace(/\\/g, "/");
      const prefix = portalPrefix(file);
      if (!prefix && !FILES.test(file)) return;
      root.walkRules((rule) => {
        const p = rule.parent;
        if (p && p.type === "atrule" && /keyframes$/i.test(p.name)) return;
        if (prefix) {
          rule.selectors = rule.selectors.map((sel) => scopePortal(sel, prefix));
          return;
        }
        rule.selectors = rule.selectors.map((sel) => {
          const s = sel.trim();
          if (s.startsWith(":root") || s === "html" || s === "body") return s;
          if (s === "*") return `${P}, ${P} *`;
          return `${P} ${s}`;
        });
      });
    },
  };
}
scopeCss.postcss = true;
