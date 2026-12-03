import { useEffect, useState } from "react";
import { api } from "../api/client";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";

export default function BookmarkButton({ kind, target, label }) {
  const { user } = useAuth();
  const { t } = useI18n();
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const username = user?.username;
  const key = username + ":" + kind + ":" + target;
  const current = state?.key === key ? state : null;

  useEffect(() => {
    if (!username || !target) return;
    let active = true;
    api("/bookmarks/?" + new URLSearchParams({ kind, target }))
      .then((data) => { if (active) setState({ key, id: data[0]?.id }); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [username, kind, target, key]);

  async function toggle() {
    setBusy(true);
    setError(false);
    try {
      if (current?.id) {
        await api("/bookmarks/" + current.id + "/", { method: "DELETE" });
        setState({ key });
      } else {
        const item = await api("/bookmarks/", { method: "POST", body: { kind, target: String(target), label } });
        setState({ key, id: item.id });
      }
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  if (!user || !target) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" className="choice-pill" aria-pressed={Boolean(current?.id)} disabled={busy}
        onClick={toggle}>{t(current?.id ? "bookmarks.saved" : "bookmarks.save")}</button>
      {error && <small role="alert">{t("learningTools.error")}</small>}
    </span>
  );
}
