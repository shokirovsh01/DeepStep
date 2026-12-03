import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { offlineShell } from "./offlineShell.js";

const backend = process.env.VITE_BACKEND_TARGET || "http://127.0.0.1:8000";
const proxy = { "/api": backend, "/media": backend };

export default defineConfig({
  plugins: [react(), tailwindcss(), offlineShell()],
  server: { proxy },
  preview: { proxy },
});
