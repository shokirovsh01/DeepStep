import { useState } from "react";
import { api } from "../api/client";

export default function ExplainAnswer({ id, position, complete }) {
  const [text, setText] = useState("");
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  async function review() {
    setBusy(true);
    try {
      const result = await api("/practice/" + id + "/reasoning/", {
        method: "POST", body: { position, explanation: text },
      });
      setFeedback(result.feedback);
    } catch { setFeedback("Проверка объяснения сейчас недоступна."); }
    finally { setBusy(false); }
  }
  return <details className="mt-2 text-sm">
    <summary className="w-fit cursor-pointer">Почему я выбрал этот ответ</summary>
    <textarea aria-label="Моё объяснение" value={text} maxLength={1400} onChange={(event) => setText(event.target.value)}
      className="mt-2 block w-full rounded-lg border border-slate-300 p-2 dark:border-slate-700" rows={2} />
    {complete ? <button type="button" className="choice-pill mt-2" disabled={busy || text.trim().length < 3} onClick={review}>Сравнить с разбором</button>
      : <p className="mt-2">Объяснение можно проверить после сдачи теста.</p>}
    {feedback && <p role="status" className="mt-2 whitespace-pre-wrap">{feedback}</p>}
  </details>;
}
