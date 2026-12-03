import { useEffect, useState } from "react";
import { useI18n } from "../context/useI18n";
import Home from "./Home";

export default function MobileHome() {
  const { t } = useI18n();
  const [prompt, setPrompt] = useState(() => window.deepStepInstallPrompt || null);
  const [instructions, setInstructions] = useState(false);
  const [installed, setInstalled] = useState(() =>
    Boolean(window.deepStepAndroid) || window.matchMedia("(display-mode: standalone)").matches);
  useEffect(() => {
    function update() { setPrompt(window.deepStepInstallPrompt || null); }
    function complete() { setInstalled(true); setPrompt(null); }
    window.addEventListener("deepstep-install-ready", update);
    window.addEventListener("appinstalled", complete);
    return () => {
      window.removeEventListener("deepstep-install-ready", update);
      window.removeEventListener("appinstalled", complete);
    };
  }, []);

  async function install() {
    if (!prompt) { setInstructions(true); return; }
    await prompt.prompt();
    const result = await prompt.userChoice;
    if (result.outcome === "accepted") setInstalled(true);
    window.deepStepInstallPrompt = null;
    setPrompt(null);
  }

  return <div className="app-home app-mobile-home">
    <Home compact />
    {!installed && <button type="button" className="choice-pill w-fit" onClick={install}>{t("mobile.install")}</button>}
    {instructions && <p className="text-sm" role="status">{t("mobile.installHint")}</p>}
  </div>;
}
