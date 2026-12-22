import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import scopeCss from "./scope-css.js";

// Dev: every /api request goes to unified_backend, so the browser sees one
// origin (no CORS, and the httpOnly refresh cookie on /api/auth works).
// Backend address: API_TARGET in frontend/.env.local, default port 5000
// (the backend's default PORT). Dev port: FRONTEND_PORT, default 5174 (5173
// is left free for the original svce-erp clone).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const target = env.API_TARGET || "http://localhost:5000";
  return {
    plugins: [react()],
    css: { postcss: { plugins: [scopeCss()] } },
    server: {
      port: Number(env.FRONTEND_PORT) || 5174,
      strictPort: true,
      proxy: { "/api": { target, changeOrigin: false } },
    },
  };
});
