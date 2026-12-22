// Build-time PostCSS plugin.
// The CR, Lab Technician and Login stylesheets use short, common class names (.card, .btn, .app ...).
// The MD and Dean portals ship their own styles with the same names, so we scope ours under
// `.erp` (zero specificity via :where) to keep the portals from affecting each other.
const FILES = /\/src\/(app\.css|LoginPage\.css|lab\/lab\.css|faculty\/fac\.css)(\?.*)?$/;
const P = ":where(.erp)";

// Student and Principal portals: every selector gets .sp / .pp so shared names such as
// .card and .btn cannot clash with other portals. :root / html / body rules become the wrapper itself.
const portalPrefix = (file) => (file.includes("/src/student/") ? ".sp" : file.includes("/src/principal/") ? ".pp" : null);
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
