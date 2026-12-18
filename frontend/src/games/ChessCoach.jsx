import { useEffect, useState } from "react";
import { Chess } from "chess.js";

const pieces = { p: "пешку", n: "коня", b: "слона", r: "ладью", q: "ферзя" };
const center = new Set(["d4", "d5", "e4", "e5"]);

function explanation({ move, reply, avoidsImmediateMate }) {
  if (avoidsImmediateMate) return "После этого хода соперник не может поставить мат в один ход.";
  if (move.san.endsWith("#")) return "Этот ход сразу ставит мат.";
  if (move.promotion) return "Пешка превращается в более сильную фигуру.";
  if (/^O-O/.test(move.san)) return "Рокировка уводит короля из центра и выводит ладью в игру.";
  if (new Chess(move.before).isCheck()) return "Этот ход выводит короля из-под шаха и оставляет выгодное продолжение.";
  if (move.captured && !reply?.captured) return "Ход берёт " + pieces[move.captured] + ". В расчётном ответе соперник не возвращает материал сразу.";
  if (move.captured) return "Ход начинает размен. Смотри на позицию после ответного взятия.";
  if (move.san.endsWith("+")) return "Ход вынуждает соперника сначала защитить короля.";
  if (move.piece === "p" && center.has(move.to)) return "Пешка занимает центр и контролирует соседние поля.";
  if ((move.piece === "n" || move.piece === "b") && move.from.endsWith(move.color === "b" ? "8" : "1")) return "Лёгкая фигура выходит с первой горизонтали и получает больше доступных полей.";
  const board = new Chess(move.after);
  const target = board.board().flat().find((piece) => piece && piece.color !== move.color &&
    (piece.type === "q" || piece.type === "r") && board.attackers(piece.square, move.color).includes(move.to));
  if (target) return "С нового поля фигура атакует " + pieces[target.type] + " на " + target.square + ".";
  return "В коротком расчёте этот ход сохраняет более выгодную позицию после ответа соперника.";
}

function mistake({ missedMate, allowedMate, actualReply, difference }) {
  if (missedMate) return "Здесь был рассчитанный путь к мату.";
  if (allowedMate) return actualReply?.san.endsWith("#")
    ? "Соперник мог поставить мат ходом " + actualReply.san + "."
    : "Ход дал сопернику возможность поставить мат.";
  if (actualReply?.captured) return "После ответа " + actualReply.san + " соперник может взять " + pieces[actualReply.captured] + ".";
  return "В коротком расчёте оценка позиции ухудшилась примерно на " + (difference / 100).toFixed(1).replace(".", ",") + " пешки.";
}

const reviewStorage = "deepstep-chess-reviews:v2";

function readReviews() {
  try {
    const value = JSON.parse(localStorage.getItem(reviewStorage));
    return Array.isArray(value) ? value : [];
  } catch { return []; }
}

function storeReview(key, findings) {
  try {
    const next = [{ key, findings }, ...readReviews().filter((entry) => entry.key !== key)].slice(0, 25);
    localStorage.setItem(reviewStorage, JSON.stringify(next));
  } catch { /* Recalculate the review on the next visit. */ }
}

export default function ChessCoach({ fen, history, canHint, finished, onMark, onPreview, onEnd, previewing,
  side = "w", cacheKey = null }) {
  const [requested, setRequested] = useState(null);
  const [result, setResult] = useState(null);
  const kind = finished && history ? "review" : canHint && requested === fen ? "hint" : null;
  const job = kind ? kind + ":" + side + ":" + history : null;
  const [cached] = useState(() => cacheKey && readReviews().find((entry) => entry.key === cacheKey));
  const saved = kind === "review" && cached?.key === cacheKey && Array.isArray(cached?.findings)
    ? cached.findings : null;
  const current = saved ? { kind: "review", findings: saved } : job && result?.job === job ? result.data : null;

  useEffect(() => {
    if (!job || saved) return;
    let worker;
    let active = true;
    function update(data) {
      if (!active) return;
      if (cacheKey && data.kind === "review") storeReview(cacheKey, data.findings);
      setResult({ job, data });
    }
    try {
      worker = new Worker(new URL("./chessCoach.worker.js", import.meta.url), { type: "module" });
      worker.onmessage = ({ data }) => update(data);
      worker.onerror = () => update({ kind: "error" });
      worker.postMessage({ kind, side, history: history.split(" ").filter(Boolean) });
    } catch {
      queueMicrotask(() => update({ kind: "error" }));
    }
    return () => {
      active = false;
      worker?.terminate();
    };
  }, [cacheKey, history, job, kind, saved, side]);

  const hint = current?.kind === "hint" ? current.analysis : null;
  const review = current?.kind === "review" ? current.findings : null;

  return <section className="glass-panel space-y-3 rounded-2xl p-4" aria-label="Шахматный помощник">
    <h2 className="font-bold">{finished ? "Разбор партии" : "Шахматный помощник"}</h2>
    <p className="text-sm">Советы основаны на коротком расчёте ходов.</p>
    {!finished && <div className="choice-pills">
      <button type="button" className="choice-pill" disabled={!canHint || (kind === "hint" && !current) || current?.kind === "error"}
        onClick={() => hint ? onMark(hint.move) : setRequested(fen)}>
        {hint ? "Показать ход на доске" : "Подсказать ход"}
      </button>
      {history && <button type="button" className="choice-pill" onClick={onEnd}>Закончить и разобрать</button>}
    </div>}
    {finished && !history && <p>В этой партии ещё не было ходов.</p>}
    {kind && !current && <p role="status">{finished ? "Проверяю твои ходы…" : "Сравниваю ходы…"}</p>}
    {current?.kind === "error" && <p role="alert">Помощник недоступен для этой позиции.</p>}
    {current?.kind === "progress" && <p role="status">Проверено {current.done} из {current.total} твоих ходов.</p>}
    {hint && <div role="status" className="space-y-1 rounded-lg bg-indigo-500/10 p-3 text-sm">
      <p><strong>Совет {hint.move.san}</strong> · {hint.move.from} → {hint.move.to}</p>
      <p>{explanation(hint)}</p>
      {hint.reply && <p>Возможный ответ бота {hint.reply.san}.</p>}
    </div>}
    {current?.kind === "hint" && !hint && <p role="status">Для этой позиции не удалось рассчитать подсказку.</p>}
    {review && (review.length ? <>
      <p role="status">Ходов с заметным ухудшением позиции — {review.length}.</p>
      {previewing && <button type="button" className="choice-pill" onClick={() => onPreview(null)}>Вернуть итоговую доску</button>}
      <ol className="space-y-2">
        {review.map((item) => <li key={item.ply} className="space-y-1.5 rounded-lg border border-slate-400/40 p-3 text-sm">
          <h3 className="font-semibold">Ход {item.number} · {item.actual.san} · {
            item.allowedMate || item.missedMate || item.difference >= 250 ? "грубая ошибка" : "ошибка"
          }</h3>
          <p>{mistake(item)}</p>
          <p><strong>Лучше {item.move.san}.</strong> {explanation(item)}</p>
          <button type="button" className="choice-pill" onClick={() => onPreview(item)}>Показать позицию</button>
        </li>)}
      </ol>
    </> : <p role="status">Заметных ошибок в расчёте помощника не найдено.</p>)}
  </section>;
}
