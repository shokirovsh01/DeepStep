import {motionStyles} from "./motionStyles.js";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { offlineShell } from "./offlineShell.js";

const backend = process.env.VITE_BACKEND_TARGET || "http://127.0.0.1:8000";
const proxy = { "/api": backend, "/media": backend, "/ws/chess": { target: backend, ws: true } };

export default defineConfig({
  build: {target:["chrome87","safari14","firefox85"]},
  css: {postcss:{plugins:[motionStyles]}},
  worker: {format:"es"},
  plugins: [react(), tailwindcss(), offlineShell()],
  server: { proxy },
  preview: { proxy },
});
