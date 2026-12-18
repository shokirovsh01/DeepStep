import { useMemo, useState } from "react";
import { Chess } from "chess.js";
import { Link } from "react-router-dom";
import ChessBoard, { PromotionPicker } from "./ChessBoard";
import { chessLessons } from "./chessLessons";

const progressKey = "deepstep-chess-lessons";
const lessonIds = new Set(chessLessons.map((lesson) => lesson.id));

function readProgress() {
  try {
    const value = JSON.parse(localStorage.getItem(progressKey));
    return new Set(Array.isArray(value) ? value.filter((id) => lessonIds.has(id)) : []);
  } catch {
    return new Set();
  }
}

export default function ChessTrainer() {
  const [completed, setCompleted] = useState(readProgress);
  const [index, setIndex] = useState(() => Math.max(0, chessLessons.findIndex((lesson) => !completed.has(lesson.id))));
  const [attempt, setAttempt] = useState(0);
  const lesson = chessLessons[index];

  function markComplete() {
    const next = new Set(completed).add(lesson.id);
    setCompleted(next);
    try { localStorage.setItem(progressKey, JSON.stringify([...next])); } catch { /* Keep progress in the current session. */ }
  }

  function openLesson(next) {
    setIndex(next);
    setAttempt((value) => value + 1);
  }

  return <section className="space-y-4">
    <header className="glass-panel rounded-2xl p-4 sm:p-5">
      <h2 className="text-2xl font-bold">Шахматный помощник</h2>
      <p className="mt-1">Освой ходы фигур, защиту короля и первые тактические приёмы.</p>
      <p className="mt-3 text-sm">Пройдено {completed.size} из {chessLessons.length}</p>
      <progress className="mt-1 h-2 w-full accent-indigo-500" aria-label="Пройденные уроки"
        value={completed.size} max={chessLessons.length} />
    </header>
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(13rem,16rem)]">
      <Lesson key={lesson.id + ":" + attempt} lesson={lesson} onComplete={markComplete}
        onRetry={() => openLesson(index)} onNext={index + 1 < chessLessons.length ? () => openLesson(index + 1) : null} />
      <nav className="glass-panel self-start rounded-2xl p-3" aria-label="Уроки шахмат">
        <ul className="grid gap-1 sm:grid-cols-2 lg:grid-cols-1">
          {chessLessons.map(({ id, title }, position) => <li key={id}>
            <button type="button" aria-current={position === index ? "step" : undefined}
              className="w-full rounded-lg px-3 py-2 text-start text-sm hover:bg-indigo-500/10 aria-[current=step]:bg-indigo-500/15 aria-[current=step]:font-semibold"
              onClick={() => openLesson(position)}>
              {position + 1}. {title}{completed.has(id) && <span aria-label="Пройдено"> ✓</span>}
            </button>
          </li>)}
        </ul>
      </nav>
    </div>
  </section>;
}

function Lesson({ lesson, onComplete, onRetry, onNext }) {
  const [fen, setFen] = useState(lesson.fen);
  const [step, setStep] = useState(0);
  const [selected, setSelected] = useState(null);
  const [hint, setHint] = useState(0);
  const [promotion, setPromotion] = useState([]);
  const [feedback, setFeedback] = useState("");
  const [lastMove, setLastMove] = useState(null);
  const complete = step === lesson.line.length;
  const game = useMemo(() => new Chess(fen), [fen]);
  const expected = lesson.line[step];
  const legal = selected ? game.moves({ square: selected, verbose: true }) : [];

  function play(move) {
    setPromotion([]);
    const board = new Chess(game.fen());
    const played = board.move(move);
    let solved = played.lan === expected;
    if (lesson.goal === "mate") solved = board.isCheckmate();
    if (lesson.goal === "escape") solved = true;
    if (!solved) {
      setSelected(null);
      setFeedback(board.isCheck() && lesson.goal === "mate"
        ? "Это шах, но у чёрных есть ответ. Попробуй лишить короля всех путей отхода."
        : "Ход разрешён. В этой позиции попробуй выполнить задачу урока.");
      return;
    }
    let next = step + 1;
    let previous = played;
    if (next < lesson.line.length) {
      const reply = lesson.line[next];
      previous = board.move({ from: reply.slice(0, 2), to: reply.slice(2, 4) });
      next++;
    }
    setLastMove(previous);
    setFen(board.fen());
    setStep(next);
    setSelected(null);
    setHint(0);
    setFeedback(next === lesson.line.length ? lesson.answer : "Хорошо. Чёрные ответили ходом " + previous.san + ".");
    if (next === lesson.line.length) onComplete();
  }

  function chooseSquare(square) {
    if (game.get(square)?.color === game.turn()) {
      setSelected(selected === square ? null : square);
      setFeedback("");
      return;
    }
    if (!selected) {
      setFeedback("Сначала выбери белую фигуру, которой хочешь сходить.");
      return;
    }
    const moves = legal.filter((move) => move.to === square);
    if (moves.length > 1) setPromotion(moves);
    else if (moves.length) play(moves[0]);
    else setFeedback(game.isCheck()
      ? "Этот ход оставляет короля под шахом или нарушает правила движения фигуры."
      : "Эта фигура не может попасть на выбранную клетку. Доступные поля отмечены на доске.");
  }

  return <div className="min-w-0 space-y-3">
    <div className="glass-panel space-y-2 rounded-2xl p-4">
      <h3 className="text-lg font-bold">{lesson.title}</h3>
      <p className="text-sm leading-relaxed">{lesson.rule}</p>
      <p className="font-semibold">{complete ? "Урок пройден" : step ? lesson.nextTask : lesson.task}</p>
      {hint > 0 && !complete && <p role="status" className="rounded-lg bg-indigo-500/10 p-2 text-sm">
        {step ? lesson.nextHint : lesson.hint}
        {hint > 1 && " Ход " + expected.slice(0, 2) + " → " + expected.slice(2, 4) + "."}
      </p>}
    </div>
    <div className="max-w-[28rem]">
      <ChessBoard game={game} selected={selected} moves={legal}
        lastMove={!complete && hint > 1 ? { from: expected.slice(0, 2), to: expected.slice(2, 4) } : lastMove}
        disabled={complete || promotion.length > 0} onPlay={play} onPromote={setPromotion} onSquare={chooseSquare} />
    </div>
    <PromotionPicker choices={promotion} onPick={play} onCancel={() => setPromotion([])} />
    <p role="status" className="min-h-6 text-sm">{feedback}</p>
    <div className="choice-pills">
      {complete ? <>
        {onNext ? <button type="button" className="gradient-btn px-4 py-2" onClick={onNext}>Следующий урок</button>
          : <Link className="gradient-btn px-4 py-2" to="/games/chess">Сыграть с ботом</Link>}
        <button type="button" className="choice-pill" onClick={onRetry}>Повторить урок</button>
      </> : <>
        <button type="button" className="choice-pill" disabled={hint > 1} onClick={() => setHint(hint + 1)}>
          {hint ? "Показать ход" : "Подсказка"}
        </button>
        <button type="button" className="choice-pill" onClick={onRetry}>Начать заново</button>
      </>}
    </div>
  </div>;
}

