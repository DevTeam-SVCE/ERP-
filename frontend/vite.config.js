import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import scopeCss from "./scope-css.js";

export default defineConfig({
  plugins: [react()],
  css: { postcss: { plugins: [scopeCss()] } },
});
