import { useEffect, useRef, useState } from "react";
import { api } from "../api/client";
import { useAuth } from "../context/useAuth";

export default function TaskDraft({ target, onUse }) {
  const { user } = useAuth();
  if (!user) return null;
  return <Draft key={user.username + target} target={target} onUse={onUse} />;
}

function Draft({ target, onUse }) {
  const url = "/practice/draft/" + target + "/";
  const [draft, setDraft] = useState(null);
  const [status, setStatus] = useState("");
  const canvas = useRef(null);
  const current = useRef(null);

  useEffect(() => {
    let active = true;
    api(url).then((data) => { if (active) setDraft(data); })
      .catch(() => { if (active) setStatus("Черновик не загрузился."); });
    return () => { active = false; };
  }, [url]);
  useEffect(() => {
    const board = canvas.current;
    if (!board || !draft) return;
    const ctx = board.getContext("2d");
    ctx.clearRect(0, 0, board.width, board.height);
    ctx.strokeStyle = "#9eb7ff"; ctx.lineWidth = 2; ctx.lineCap = "round"; ctx.lineJoin = "round";
    for (const stroke of draft.strokes) {
      ctx.beginPath();
      ctx.moveTo(stroke[0][0]*board.width, stroke[0][1]*board.height);
      for (const [x,y] of stroke) ctx.lineTo(x*board.width, y*board.height);
      ctx.stroke();
    }
  }, [draft]);

  function point(event) {
    const box = event.currentTarget.getBoundingClientRect();
    const clamp = (n) => Math.max(0, Math.min(1, n));
    return [clamp((event.clientX-box.left)/box.width), clamp((event.clientY-box.top)/box.height)];
  }

  async function save() {
    setStatus("Сохраняется…");
    try { await api(url, { method: "PUT", body: draft }); setStatus("Черновик сохранён."); }
    catch { setStatus("Не удалось сохранить черновик."); }
  }

  return <details className="stats-card space-y-3 rounded-xl p-4">
    <summary className="cursor-pointer font-bold">Черновик задачи</summary>
    {draft && <>
      <textarea value={draft.text} maxLength={12000} rows={4} aria-label="Вычисления и заметки"
        onChange={(e) => setDraft({ ...draft, text: e.target.value })}
        className="w-full rounded-lg border border-slate-300 p-2 dark:border-slate-700" placeholder="Вычисления и формулы" />
      <canvas ref={canvas} width={720} height={250} aria-label="Поле для рисунка"
        className="w-full touch-none rounded-lg border border-slate-700 bg-slate-950"
        onPointerDown={(event) => {
          if (current.current !== null || draft.strokes.length >= 40) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          current.current = event.pointerId;
          const position = point(event);
          setDraft((value) => ({ ...value, strokes: [...value.strokes, [position]] }));
        }}
        onPointerMove={(event) => {
          if (current.current !== event.pointerId) return;
          const position = point(event);
          setDraft((value) => {
            const last = value.strokes.at(-1);
            if (!last || last.length >= 250) return value;
            return { ...value, strokes: [...value.strokes.slice(0,-1), [...last, position]] };
          });
        }}
        onLostPointerCapture={() => { current.current = null; }} />
      <div className="flex flex-wrap gap-2">
        <button type="button" className="choice-pill" onClick={() => setDraft({ ...draft, strokes: draft.strokes.slice(0,-1) })}
          disabled={!draft.strokes.length}>Убрать последний штрих</button>
        <button type="button" className="choice-pill" onClick={save} disabled={status === "Сохраняется…"}>Сохранить черновик</button>
        {onUse && <button type="button" className="choice-pill" onClick={() => onUse(draft.text, canvas.current, draft.strokes.length)}
          disabled={!draft.text.trim() && !draft.strokes.length}>Перенести в решение</button>}
      </div>
    </>}
    {status && <p role="status" className="text-sm">{status}</p>}
  </details>;
}
