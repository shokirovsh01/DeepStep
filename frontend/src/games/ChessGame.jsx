import { useEffect, useState } from "react";
import { Chess } from "chess.js";
import { useI18n } from "../context/useI18n";

const LEVELS = ["easy", "normal", "hard"];
const FILES = "abcdefgh";
const PIECES = { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" };

export default function ChessGame() {
  const { t } = useI18n();
  const [game] = useState(() => new Chess());
  const [fen, setFen] = useState(() => game.fen());
  const [level, setLevel] = useState("normal");
  const [selected, setSelected] = useState(null);
  const [promotion, setPromotion] = useState([]);
  const [lastMove, setLastMove] = useState(null);
  const [botFailed, setBotFailed] = useState(false);

  const over = game.isGameOver();
  const botTurn = game.turn() === "b";
  const moves = selected ? game.moves({ square: selected, verbose: true }) : [];
  const history = game.history();

  useEffect(() => {
    if (!botTurn || over) return;
    let worker;
    let stopped = false;
    const fail = () => {
      if (!stopped && game.fen() === fen) setBotFailed(true);
    };
    try {
      worker = new Worker(new URL("./chessBot.worker.js", import.meta.url), { type: "module" });
      worker.onmessage = ({ data }) => {
        if (stopped || game.fen() !== fen) return;
        if (!data) {
          fail();
          return;
        }
        const move = game.move(data);
        setLastMove(move);
        setFen(game.fen());
      };
      worker.onerror = fail;
      worker.postMessage({ fen, level });
    } catch {
      queueMicrotask(fail);
    }
    return () => {
      stopped = true;
      worker?.terminate();
    };
  }, [botTurn, over, fen, game, level]);

  function play(move) {
    setLastMove(game.move(move));
    setFen(game.fen());
    setSelected(null);
    setPromotion([]);
  }

  function chooseSquare(square) {
    if (selected === square) {
      setSelected(null);
      return;
    }
    const choices = moves.filter((move) => move.to === square);
    if (choices.length > 1) {
      setPromotion(choices);
    } else if (choices.length) {
      play(choices[0]);
    } else {
      setSelected(game.get(square)?.color === "w" ? square : null);
    }
  }

  function restart() {
    game.reset();
    setFen(game.fen());
    setLastMove(null);
    setSelected(null);
    setPromotion([]);
    setBotFailed(false);
  }

  let status = "yourTurn";
  if (game.isCheckmate()) status = botTurn ? "youWon" : "botWon";
  else if (over) status = "draw";
  else if (botFailed) status = "botError";
  else if (botTurn) status = "thinking";
  else if (game.isCheck()) status = "inCheck";

  return (
    <div className="grid max-w-5xl gap-6 lg:grid-cols-[minmax(0,35rem)_minmax(0,1fr)]">
      <div>
        <div className="grid aspect-square grid-cols-8 grid-rows-8 overflow-hidden rounded-xl border border-slate-700">
          {game.board().map((row, y) => row.map((piece, x) => {
            const square = FILES[x] + (8 - y);
            const dark = (x + y) % 2 === 1;
            const available = moves.some((move) => move.to === square);
            const previous = lastMove?.from === square || lastMove?.to === square;
            const color = selected === square ? "bg-amber-300"
              : previous ? (dark ? "bg-teal-600" : "bg-teal-200")
              : dark ? "bg-[#526881]" : "bg-[#dbe7ee]";
            const description = piece
              ? square + " · " + t(piece.color === "w" ? "chess.white" : "chess.black") + " · " + t("chess.piece." + piece.type)
              : square;

            return (
              <button
                key={square}
                type="button"
                data-square={square}
                aria-label={description}
                aria-pressed={selected === square}
                disabled={botTurn || over || promotion.length > 0}
                onClick={() => chooseSquare(square)}
                className={"relative flex min-w-0 items-center justify-center leading-none focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-amber-400 " + color}
              >
                {x === 0 && <span aria-hidden="true" className={"absolute left-0.5 top-0.5 text-[9px] font-bold sm:left-1 sm:top-1 " + (dark && selected !== square ? "text-white" : "text-slate-700")}>{8 - y}</span>}
                {y === 7 && <span aria-hidden="true" className={"absolute bottom-0.5 right-0.5 text-[9px] font-bold sm:bottom-1 sm:right-1 " + (dark && selected !== square ? "text-white" : "text-slate-700")}>{FILES[x]}</span>}
                {piece && (
                  <span aria-hidden="true" className={"select-none font-serif text-[clamp(1.4rem,5.8vw,3.2rem)] " + (piece.color === "w"
                    ? "text-white [text-shadow:0_1px_2px_#192537,0_0_2px_#192537]"
                    : "text-[#172133] [text-shadow:0_1px_1px_#cbd5e1]")}>
                    {PIECES[piece.type]}
                  </span>
                )}
                {available && (
                  <span aria-hidden="true" className={piece
                    ? "pointer-events-none absolute inset-[9%] rounded-full border-4 border-amber-400"
                    : "pointer-events-none absolute aspect-square w-1/4 rounded-full bg-slate-950/40"} />
                )}
              </button>
            );
          }))}
        </div>
      </div>

      <div className="space-y-4">
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="font-semibold">{t("chess.level")}</h2>
          <div className="choice-pills">
            {LEVELS.map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={level === option}
                disabled={botTurn && !over}
                onClick={() => setLevel(option)}
                className="choice-pill"
              >
                {t("chess." + option)}
              </button>
            ))}
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400">{t("chess.playWhite")}</p>
          <p role="status" className="text-sm font-semibold text-indigo-700 dark:text-indigo-300">{t("chess." + status)}</p>
          <button type="button" onClick={restart} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold dark:border-slate-700">
            {t("games.restart")}
          </button>
        </div>

        {promotion.length > 0 && (
          <div className="space-y-2 rounded-2xl border border-indigo-400 p-4" role="group" aria-label={t("chess.promote")}>
            <p className="text-sm font-semibold">{t("chess.promote")}</p>
            <div className="flex flex-wrap gap-2">
              {promotion.map((move) => (
                <button key={move.promotion} type="button" onClick={() => play(move)} aria-label={t("chess.piece." + move.promotion)} className="rounded-lg border border-slate-400 px-3 py-1 font-serif text-2xl">
                  {PIECES[move.promotion]}
                </button>
              ))}
              <button type="button" onClick={() => setPromotion([])} className="px-2 text-sm">
                {t("games.cancel")}
              </button>
            </div>
          </div>
        )}

        {history.length > 0 && (
          <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
            <h2 className="mb-2 text-sm font-semibold">{t("chess.moves")}</h2>
            <ol className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-sm sm:grid-cols-3">
              {history.map((move, index) => (
                <li key={index}>{Math.floor(index / 2) + 1}{index % 2 ? "…" : "."} {move}</li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </div>
  );
}
