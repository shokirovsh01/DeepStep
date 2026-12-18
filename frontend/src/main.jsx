import "./mobileCompat";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import AppRoot from "./AppRoot";
import "./index.css";
import "./atlas.css";
import "./web.css";
import "./orbit-theme.css";
import "./appearance.css";
import "./unified.css";
import "./journeys.css";

const hosted=location.pathname.match(/^\/p\/([a-f0-9-]{36})\/?$/i);
const offline = location.pathname === "/offline-preview";

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  window.deepStepInstallPrompt = event;
  window.dispatchEvent(new Event("deepstep-install-ready"));
});
if (import.meta.env.PROD && "serviceWorker" in navigator && !window.deepStepAndroid && !offline) {
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}

const root=createRoot(document.getElementById("root"));
if(hosted){
  import("./pages/PublicSite").then(({default:PublicSite})=>root.render(<PublicSite id={hosted[1]}/>));
}else root.render(
  <StrictMode>
    {window.deepStepTemporaryStorage && <aside role="status" style={{padding:8,background:"#182543",color:"white"}}>Хранилище браузера недоступно. Локальные изменения исчезнут при перезагрузке.</aside>}
    <AppRoot offline={offline} /></StrictMode>,
);
