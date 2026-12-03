import { useState } from "react";
import { api } from "../api/client";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";

export default function ReportQuestion({ source }) {
  const { user } = useAuth();
  const { t } = useI18n();
  const [comment, setComment] = useState("");
  const [status, setStatus] = useState("");
  if (!user || !source) return null;

  async function send() {
    if (comment.trim().length < 3 || status === "loading") return;
    setStatus("loading");
    try {
      await api("/practice/reports/", { method: "POST", body: { ...source, comment: comment.trim() } });
      setStatus("sent");
    } catch {
      setStatus("error");
    }
  }

  return (
    <details className="mt-2 text-sm">
      <summary className="w-fit cursor-pointer text-slate-600 dark:text-slate-300">{t("report.action")}</summary>
      {status === "sent" ? <p role="status">{t("report.sent")}</p> : (
        <div className="grid max-w-xl justify-items-start gap-2 p-2">
          <textarea rows={2} value={comment} maxLength={1200} onChange={(event) => setComment(event.target.value)}
            aria-label={t("report.reason")} placeholder={t("report.reason")}
            className="w-full rounded-lg border border-slate-300 p-2 dark:border-slate-700" />
          <button className="choice-pill" type="button" disabled={comment.trim().length < 3 || status === "loading"}
            onClick={send}>{t("report.send")}</button>
          {status === "error" && <p role="alert">{t("practice.error")}</p>}
        </div>
      )}
    </details>
  );
}
