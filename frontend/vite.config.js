import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import scopeCss from "./scope-css.js";

// Dev: every /api request goes to unified_backend, so the browser sees one
// origin (no CORS, and the httpOnly refresh cookie on /api/auth works).
// Backend address: API_TARGET in frontend/.env.local, default port 5000
// (the backend's default PORT). Dev port: FRONTEND_PORT, default 5174 (5173
// is left free for the original svce-erp clone).
//
// The Admin, HOD and Faculty screens in src/rn are React Native code (moved
// from unified-frontend). They run on react-native-web: `react-native` is
// aliased to it, and the native-only modules they import go to the web
// stand-ins in src/rn-web (see src/rn-web/README.md).
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const shim = (f) => here(`./src/rn-web/${f}`);

const RN_ALIASES = [
  { find: /^react-native$/, replacement: "react-native-web" },
  { find: /^@react-navigation\/native$/, replacement: shim("navigation.jsx") },
  { find: /^react-native-reanimated$/, replacement: shim("reanimated.jsx") },
  { find: /^react-native-svg$/, replacement: shim("svg.jsx") },
  { find: /^expo-linear-gradient$/, replacement: shim("gradient.jsx") },
  { find: /^@expo\/vector-icons\/MaterialCommunityIcons$/, replacement: shim("icons-mci.jsx") },
  { find: /^(@react-native-vector-icons\/material-design-icons|react-native-vector-icons\/MaterialCommunityIcons)$/, replacement: shim("icons-mci.jsx") },
  { find: /^@expo\/vector-icons$/, replacement: shim("icons.jsx") },
  { find: /^@react-native-async-storage\/async-storage$/, replacement: shim("storage.js") },
  { find: /^@react-native-picker\/picker$/, replacement: shim("picker.jsx") },
  { find: /^@react-native-community\/datetimepicker$/, replacement: shim("datetimepicker.jsx") },
  { find: /^expo-(document|image)-picker$/, replacement: shim("pickers.js") },
  { find: /^expo-(file-system|sharing)$/, replacement: shim("files.js") },
  { find: /^(expo-status-bar|react-native-gesture-handler)$/, replacement: shim("noop.jsx") },
  // react-native-paper's colour maths, made to understand theme tokens (var(--x))
  { find: /^color$/, replacement: shim("color.js") },
  { find: /^color-original$/, replacement: here("./node_modules/color/index.js") },
  { find: /^@react-native\/normalize-colors$/, replacement: shim("normalize-colors.js") },
  { find: /^normalize-colors-original$/, replacement: here("./node_modules/@react-native/normalize-colors/index.js") },
];

// The moved screens load images with require("../assets/x.png"); Vite needs imports.
function rnAssetRequire() {
  return {
    name: "rn-asset-require",
    enforce: "pre",
    transform(code, id) {
      if (!/\/src\/rn\/.*\.(tsx?|jsx?)$/.test(id.replace(/\\/g, "/")) || !code.includes("require(")) return null;
      const imports = [];
      const out = code.replace(/require\(\s*(['"])([^'"]+\.(?:png|jpe?g|gif|svg|webp))\1\s*\)/g, (_m, _q, p) => {
        const name = `__rn_asset_${imports.length}`;
        imports.push(`import ${name} from ${JSON.stringify(p)};`);
        return name;
      });
      return imports.length ? { code: imports.join("\n") + "\n" + out, map: null } : null;
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const target = env.API_TARGET || "http://localhost:5000";
  return {
    plugins: [rnAssetRequire(), react()],
    css: { postcss: { plugins: [scopeCss()] } },
    resolve: {
      alias: RN_ALIASES,
      extensions: [".web.tsx", ".web.ts", ".web.jsx", ".web.js", ".tsx", ".ts", ".jsx", ".js", ".mjs", ".json"],
    },
    define: {
      __DEV__: JSON.stringify(mode !== "production"),
      // the moved screens read their API base from here; /api is proxied below
      "process.env.EXPO_PUBLIC_API_URL": JSON.stringify("/api"),
    },
    optimizeDeps: {
      include: ["react-native-web", "react-native-paper", "react-native-safe-area-context", "@tanstack/react-query", "axios", "react-hook-form", "zustand", "date-fns", "papaparse"],
      esbuildOptions: { resolveExtensions: [".web.js", ".web.jsx", ".js", ".jsx", ".mjs", ".json", ".ts", ".tsx"], define: { __DEV__: JSON.stringify(mode !== "production"), global: "globalThis" } },
    },
    server: {
      port: Number(env.FRONTEND_PORT) || 5174,
      strictPort: true,
      // /uploads: files the moved screens link to (documents, photos)
      proxy: { "/api": { target, changeOrigin: false }, "/uploads": { target, changeOrigin: false } },
    },
  };
});
