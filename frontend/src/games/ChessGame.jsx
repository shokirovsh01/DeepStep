import { useEffect, useState } from "react";
import { Chess } from "chess.js";
import ChessBoard, { MoveHistory, PromotionPicker } from "./ChessBoard";
import { useI18n } from "../context/useI18n";
import {downloadGame} from "./studioChess";
import ChessCoach from "./ChessCoach";

const LEVELS = ["easy", "normal", "hard"];

export default function ChessGame() {
  const { t } = useI18n();
  const [game] = useState(() => new Chess());
  const [fen, setFen] = useState(() => game.fen());
  const [level, setLevel] = useState("normal");
  const [selected, setSelected] = useState(null);
  const [promotion, setPromotion] = useState([]);
  const [lastMove, setLastMove] = useState(null);
  const [botFailed, setBotFailed] = useState(false);
  const [ended, setEnded] = useState(false);
  const [round, setRound] = useState(0);
  const [mark, setMark] = useState(null);
  const [preview, setPreview] = useState(null);

  const over = game.isGameOver();
  const finished = over || ended;
  const botTurn = game.turn() === "b";
  const moves = selected ? game.moves({ square: selected, verbose: true }) : [];
  const history = game.history();

  useEffect(() => {
    if (!botTurn || finished) return;
    let worker, reply;
    const started = performance.now();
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
        reply = setTimeout(() => {
          if(stopped || game.fen() !== fen) return;
          const move = game.move(data);
          setLastMove(move);
          setFen(game.fen());
        }, Math.max(0, 1150 - (performance.now()-started)));
      };
      worker.onerror = fail;
      worker.postMessage({ fen, level });
    } catch {
      queueMicrotask(fail);
    }
    return () => {
      stopped = true;
      clearTimeout(reply);
      worker?.terminate();
    };
  }, [botTurn, finished, fen, game, level]);

  function play(move) {
    setMark(null);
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
    setEnded(false);
    setMark(null);
    setPreview(null);
    setRound((value) => value + 1);
  }

  let status = "yourTurn";
  if (game.isCheckmate()) status = botTurn ? "youWon" : "botWon";
  else if (over) status = "draw";
  else if (botFailed) status = "botError";
  else if (botTurn) status = "thinking";
  else if (game.isCheck()) status = "inCheck";

  return (
    <div className="grid max-w-5xl gap-6 lg:grid-cols-[minmax(0,35rem)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-2">
        {preview && <p role="status" className="text-sm font-semibold">Позиция перед ходом {preview.number}. Подсвечен совет помощника.</p>}
        <ChessBoard key={round} side="w" waiting={botTurn && !finished && !botFailed} ply={history.length} game={preview ? new Chess(preview.fen) : game} selected={selected} moves={finished ? [] : moves}
          lastMove={preview?.move || mark || lastMove} disabled={botTurn || finished || promotion.length > 0} onPlay={play} onPromote={setPromotion} onSquare={chooseSquare} />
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
                disabled={botTurn && !finished}
                onClick={() => setLevel(option)}
                className="choice-pill"
              >
                {t("chess." + option)}
              </button>
            ))}
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400">{t("chess.playWhite")}</p>
          <p role="status" className="text-sm font-semibold text-indigo-700 dark:text-indigo-300">{ended ? "Партия завершена для разбора" : t("chess." + status)}</p>
          <button type="button" onClick={restart} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold dark:border-slate-700">
            {t("games.restart")}
          </button>
        </div>

        <PromotionPicker choices={promotion} onPick={play} onCancel={() => setPromotion([])} />
        {finished&&<button className="choice-pill" onClick={()=>downloadGame(null,game)}>Скачать PGN</button>}
        <ChessCoach key={round} fen={fen} history={history.join(" ")} finished={finished}
          canHint={!finished && !botTurn && promotion.length === 0} onMark={setMark}
          onPreview={setPreview} previewing={Boolean(preview)}
          onEnd={() => { setEnded(true); setSelected(null); setPromotion([]); setMark(null); }} />
        <MoveHistory moves={history} />
      </div>
    </div>
  );
}


