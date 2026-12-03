import { useEffect, useState } from "react";
import { api } from "../api/client";
import { useI18n } from "../context/useI18n";

const path = "/users/me/telegram/";

export default function TelegramConnection() {
  const { t, lang } = useI18n();
  const [status, setStatus] = useState(null);
  const [link, setLink] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    const request = new AbortController();
    api(path, { signal: request.signal }).then(setStatus).catch(() => {
      if (!request.signal.aborted) setError(true);
    });
    return () => request.abort();
  }, []);

  async function update(method) {
    setBusy(true);
    setError(false);
    try {
      const result = await api(path, { method });
      if (method === "POST") setLink(result);
      else {
        setStatus(method === "DELETE" ? { ...status, linked: false } : result);
        if (method === "DELETE" || result?.linked) setLink(null);
      }
    } catch (failure) {
      if (failure.status === 409) {
        setStatus({ ...status, linked: true });
        setLink(null);
      } else {
        setError(true);
      }
    } finally {
      setBusy(false);
    }
  }

  const code = link ? "/link " + link.code : "";
  const expiry = link ? new Date(link.expires_at).toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" }) : "";
  return <section className="stats-card space-y-3 rounded-xl p-4">
    <h2 className="text-lg font-semibold">Telegram</h2>
    <p className="text-sm">{t("telegram.description")}</p>
    {status?.linked ? <div className="flex flex-wrap items-center gap-3">
      <span role="status">{t("telegram.linked")}</span>
      <button type="button" className="choice-pill" disabled={busy} onClick={() => update("DELETE")}>{t("telegram.unlink")}</button>
    </div> : <div className="flex flex-wrap gap-2">
      <button type="button" className="choice-pill" disabled={busy || (!status && !error)} onClick={() => update("POST")}>
        {t(link ? "telegram.newCode" : "telegram.connect")}
      </button>
      <button type="button" className="choice-pill" disabled={busy} onClick={() => update("GET")}>{t("telegram.refresh")}</button>
    </div>}
    {link && <div className="grid gap-2 text-sm" aria-live="polite">
      {link.bot_url && <a className="choice-pill w-fit" href={link.bot_url} target="_blank" rel="noopener noreferrer">{t("telegram.open")}</a>}
      <label className="grid gap-1">
        <span>{t("telegram.codeHint")}</span>
        <input className="w-full rounded-lg border border-slate-400 bg-transparent px-2 py-1 font-mono" value={code} readOnly onFocus={(event) => event.target.select()} />
      </label>
      <p>{t("telegram.validUntil")} {expiry}</p>
    </div>}
    {error && <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">{t("telegram.error")}</p>}
  </section>;
}
