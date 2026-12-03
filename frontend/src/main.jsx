import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import AppRoot from "./AppRoot";
import "./index.css";
import "./atlas.css";

const offline = location.pathname === "/offline-preview";

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  window.deepStepInstallPrompt = event;
  window.dispatchEvent(new Event("deepstep-install-ready"));
});
if (import.meta.env.PROD && "serviceWorker" in navigator && !window.deepStepAndroid && !offline) {
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}

createRoot(document.getElementById("root")).render(
  <StrictMode><AppRoot offline={offline} /></StrictMode>,
);
