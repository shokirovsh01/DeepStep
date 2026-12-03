import { useEffect, useState } from "react";
import { useI18n } from "../context/useI18n";
import { balanceRound, codes, mirrorCell, routes, routeNeighbors, sameCells, shuffled } from "./miniGameRules";
import "./miniChallenges.css";

const cells = Array.from({ length: 25 }, (_, index) => index);
const smallCells = cells.slice(0, 16);
const totalRounds = 5;

function GameBoard({ title, children }) {
  const { t } = useI18n();
  return <div className="mini-board stats-card">
    <p className="mini-instructions">{t("mini." + title + ".instructions")}</p>
    {children}
  </div>;
}

function PlayButton({ label, onClick, disabled }) {
  const { t } = useI18n();
  return <button type="button" className="choice-pill" onClick={onClick} disabled={disabled}>{t("mini." + label)}</button>;
}

function toggleCell(list, value) {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

export function EchoGame() {
  const { t } = useI18n();
  const [round, setRound] = useState(1);
  const [phase, setPhase] = useState("ready");
  const [sequence, setSequence] = useState([]);
  const [picked, setPicked] = useState([]);
  const [best, setBest] = useState(0);

  function start(level) {
    setRound(level);
    setSequence(shuffled(smallCells).slice(0, level + 2));
    setPicked([]);
    setPhase("show");
  }

  useEffect(() => {
    if (phase !== "show") return;
    const timer = setTimeout(() => setPhase("guess"), 1650 + round * 170);
    return () => clearTimeout(timer);
  }, [phase, round]);

  function pick(cell) {
    if (phase !== "guess") return;
    const next = toggleCell(picked, cell);
    setPicked(next);
    if (next.length !== sequence.length) return;
    const correct = sameCells(next, sequence);
    if (correct) setBest(Math.max(best, round));
    setPhase(correct ? "won" : "lost");
  }

  return <GameBoard title="echo">
    <div className="mini-meter"><span>{t("mini.round")} {round}/{totalRounds}</span><span>{t("mini.best")} {best}</span></div>
    <p role="status">{t("mini.echo." + phase)}</p>
    <div className="mini-grid" data-columns="4">
      {smallCells.map((cell) => <button key={cell} type="button" className="mini-cell"
        data-lit={(phase === "show" || phase === "lost" || phase === "won") && sequence.includes(cell)}
        aria-pressed={picked.includes(cell)} onClick={() => pick(cell)} disabled={phase !== "guess"}>{cell + 1}</button>)}
    </div>
    <div className="mini-actions">
      {phase === "ready" && <PlayButton label="start" onClick={() => start(1)} />}
      {phase === "won" && round < totalRounds && <PlayButton label="next" onClick={() => start(round + 1)} />}
      {(phase === "lost" || (phase === "won" && round === totalRounds)) && <PlayButton label="restart" onClick={() => start(1)} />}
    </div>
  </GameBoard>;
}

export function OrbitGame() {
  const { t } = useI18n();
  const [level, setLevel] = useState(0);
  const { cells: map, moves: limit } = routes[level];
  const [position, setPosition] = useState(map.indexOf("S"));
  const [fuel, setFuel] = useState([]);
  const [used, setUsed] = useState(0);
  const totalFuel = [...map].filter((cell) => cell === "F").length;
  const won = map[position] === "G" && fuel.length === totalFuel;
  const ended = won || used >= limit;
  const neighbors = routeNeighbors(position);

  function restart(next) {
    setLevel(next);
    setPosition(routes[next].cells.indexOf("S"));
    setUsed(0);
    setFuel([]);
  }

  function move(cell) {
    if (ended || !neighbors.includes(cell) || map[cell] === "#") return;
    setPosition(cell);
    setUsed(used + 1);
    if (map[cell] === "F" && !fuel.includes(cell)) setFuel([...fuel, cell]);
  }

  function arrow(event) {
    const direction = { ArrowUp: -5, ArrowLeft: -1, ArrowRight: 1, ArrowDown: 5 }[event.key];
    if (direction === undefined) return;
    event.preventDefault();
    move(position + direction);
  }

  function cellLabel(cell, index) {
    if (index === position) return t("mini.orbit.ship");
    if (cell === "#") return t("mini.orbit.wall");
    if (cell === "G") return t("mini.orbit.dock");
    if (cell === "F" && !fuel.includes(index)) return t("mini.orbit.fuel");
    return t("mini.orbit.tile") + " " + (index + 1);
  }

  return <GameBoard title="orbit">
    <div className="mini-meter">
      <span>{t("mini.round")} {level + 1}/{routes.length}</span>
      <span>{t("mini.moves")} {limit - used}</span>
      <span>{t("mini.orbit.fuel")} {fuel.length}/{totalFuel}</span>
    </div>
    <div className="mini-grid" onKeyDown={arrow}>
      {[...map].map((cell, index) => <button type="button" key={index} className="mini-cell"
        data-kind={cell} data-lit={index === position} data-reachable={neighbors.includes(index) && cell !== "#"}
        aria-label={cellLabel(cell, index)} onClick={() => move(index)} disabled={cell === "#" || ended}>
        {index === position ? "◆" : cell === "G" ? "◎" : cell === "F" && !fuel.includes(index) ? "✦" : ""}
      </button>)}
    </div>
    <p role="status">{won ? t("mini.success") : ended ? t("mini.noMoves") : null}</p>
    <div className="mini-actions">
      <PlayButton label="retry" onClick={() => restart(level)} />
      {won && <PlayButton label={level === routes.length - 1 ? "restart" : "next"} onClick={() => restart((level + 1) % routes.length)} />}
    </div>
  </GameBoard>;
}

export function BalanceGame() {
  const { t } = useI18n();
  const [level, setLevel] = useState(1);
  const [puzzle, setPuzzle] = useState(balanceRound);
  const [picked, setPicked] = useState([]);
  const sum = picked.reduce((total, value) => total + value, 0);
  const won = sum === puzzle.target && picked.length === 3;

  function next() {
    setPuzzle(balanceRound());
    setPicked([]);
    setLevel(level === totalRounds ? 1 : level + 1);
  }

  return <GameBoard title="balance">
    <div className="mini-meter">
      <span>{t("mini.round")} {level}/{totalRounds}</span><span>{t("mini.target")} {puzzle.target}</span>
      <span>{t("mini.sum")} {sum}</span>
    </div>
    <div className="mini-actions">
      {puzzle.weights.map((weight) => <button type="button" key={weight} className="mini-cell mini-weight"
        aria-pressed={picked.includes(weight)} disabled={won || (picked.length >= 3 && !picked.includes(weight))}
        onClick={() => setPicked(toggleCell(picked, weight))}>{weight}</button>)}
    </div>
    <p role="status">{won ? t("mini.success") : picked.length === 3 ? t("mini.tryAgain") : ""}</p>
    <div className="mini-actions">
      {won ? <PlayButton label={level === totalRounds ? "restart" : "next"} onClick={next} /> :
        <PlayButton label="reset" onClick={() => setPicked([])} disabled={!picked.length} />}
    </div>
  </GameBoard>;
}

export function MirrorGame() {
  const { t } = useI18n();
  const [level, setLevel] = useState(1);
  const vertical = level % 2 === 1;

  function patternFor(next) {
    const candidates = cells.filter((cell) => next % 2 ? cell % 5 < 2 : Math.floor(cell / 5) < 2);
    return shuffled(candidates).slice(0, next + 2);
  }

  const [pattern, setPattern] = useState(() => patternFor(1));
  const [picked, setPicked] = useState([]);
  const [checked, setChecked] = useState(false);
  const answer = pattern.map((cell) => mirrorCell(cell, vertical));
  const won = checked && sameCells(picked, answer);

  function next() {
    const nextLevel = level === totalRounds ? 1 : level + 1;
    setLevel(nextLevel);
    setPattern(patternFor(nextLevel));
    setPicked([]);
    setChecked(false);
  }

  return <GameBoard title="mirror">
    <div className="mini-meter">
      <span>{t("mini.round")} {level}/{totalRounds}</span>
      <span>{t(vertical ? "mini.mirror.vertical" : "mini.mirror.horizontal")}</span>
      <span>{picked.length}/{pattern.length}</span>
    </div>
    <div className="mini-grid">
      {cells.map((cell) => {
        const coordinate = vertical ? cell % 5 : Math.floor(cell / 5);
        return <button type="button" key={cell} className="mini-cell" data-lit={pattern.includes(cell)}
          data-kind={coordinate === 2 ? "axis" : undefined} aria-pressed={picked.includes(cell)}
          aria-label={t("mini.orbit.tile") + " " + (cell + 1)} disabled={coordinate <= 2 || won}
          onClick={() => { setPicked(toggleCell(picked, cell)); setChecked(false); }}>
          {pattern.includes(cell) || picked.includes(cell) ? "◆" : ""}
        </button>;
      })}
    </div>
    <p role="status">{won ? t("mini.success") : checked ? t("mini.tryAgain") : ""}</p>
    <div className="mini-actions">
      {won ? <PlayButton label={level === totalRounds ? "restart" : "next"} onClick={next} /> :
        <PlayButton label="check" disabled={picked.length !== pattern.length} onClick={() => setChecked(true)} />}
    </div>
  </GameBoard>;
}

export function CodeGame() {
  const { t } = useI18n();
  const [level, setLevel] = useState(0);
  const [guess, setGuess] = useState("");
  const [history, setHistory] = useState([]);
  const puzzle = codes[level];
  const answer = puzzle.digits.join("");
  const won = history.includes(answer);
  const ended = won || history.length >= 4;

  function submit(event) {
    event.preventDefault();
    if (ended || !/^[1-9]{3}$/.test(guess) || history.includes(guess)) return;
    setHistory([...history, guess]);
    setGuess("");
  }

  function next() {
    setLevel((level + 1) % codes.length);
    setGuess("");
    setHistory([]);
  }

  return <GameBoard title="code">
    <div className="mini-meter"><span>{t("mini.round")} {level + 1}/{codes.length}</span><span>{t("mini.attempts")} {4 - history.length}</span></div>
    <ol className="mini-tries">
      {puzzle.clues.map((value, index) => <li key={index}>{t("mini.code.clue" + index)} <strong>{value}</strong></li>)}
    </ol>
    <form className="mini-actions" onSubmit={submit}>
      <label>{t("mini.code.entry")} <input className="mini-code-input" inputMode="numeric" value={guess} maxLength={3}
        disabled={ended} onChange={(event) => setGuess(event.target.value.replace(/[^1-9]/g, "").slice(0, 3))} /></label>
      <button type="submit" className="choice-pill" disabled={ended || guess.length !== 3 || history.includes(guess)}>{t("mini.check")}</button>
    </form>
    <ul className="mini-tries">
      {history.map((value) => <li key={value}>{value} · {t("mini.code.matches")} {puzzle.digits.filter((digit, index) => String(digit) === value[index]).length}/3</li>)}
    </ul>
    <p role="status">{won ? t("mini.success") : ended ? t("mini.code.answer") + " " + answer : ""}</p>
    {ended && <PlayButton label="next" onClick={next} />}
  </GameBoard>;
}
