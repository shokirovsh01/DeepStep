import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../context/useAuth";

export default function SaveMistakes({ attemptId, practiceId }) {
  const { user } = useAuth();
  const [cards, setCards] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  if (!user || !(attemptId || practiceId)) return null;

  async function save() {
    setBusy(true); setError(false);
    try {
      setCards(await api("/practice/review-cards/from-result/", {
        method: "POST", body: practiceId ? { practice_id: practiceId } : { attempt_id: attemptId },
      }));
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  if (cards) return (
    <div className="space-y-1" role="status">
      <p>{cards.length ? "В карточках для повторения" : "Ошибок для переноса нет."}</p>
      {cards.length > 0 && <ul className="list-disc pl-5 text-sm">
        {cards.map((card) => <li key={card.id}>{card.prompt} · <time dateTime={card.due_on}>{card.due_on}</time></li>)}
      </ul>}
      <Link className="text-sm underline" to="/review-cards">Открыть карточки</Link>
    </div>
  );
  return <div>
    <button type="button" className="choice-pill" disabled={busy} onClick={save}>Добавить ошибки в карточки</button>
    {error && <p role="alert" className="text-sm">Не удалось добавить карточки.</p>}
  </div>;
}
