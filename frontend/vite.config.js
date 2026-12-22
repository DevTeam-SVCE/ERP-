import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import scopeCss from "./scope-css.js";

// Dev: every /api request goes to unified_backend, so the browser sees one
// origin (no CORS, and the httpOnly refresh cookie on /api/auth works).
// Backend address: API_TARGET in frontend/.env.local, default port 5000
// (the backend's default PORT).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const target = env.API_TARGET || "http://localhost:5000";
  return {
    plugins: [react()],
    css: { postcss: { plugins: [scopeCss()] } },
    server: {
      port: 5173,
      strictPort: true,
      proxy: { "/api": { target, changeOrigin: false } },
    },
  };
});
