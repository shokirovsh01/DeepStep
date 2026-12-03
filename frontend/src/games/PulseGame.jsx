import { useEffect, useState } from "react";
import { useI18n } from "../context/useI18n";

const CELLS = 16;
const DURATION = 25000;
const RECORD_KEY = "deepstep-pulse-best";

function signal(previous) {
  const positions = Array.from({ length: CELLS }, (_, index) => index);
  const candidates = positions.filter((index) => index !== previous);
  const target = candidates[Math.floor(Math.random() * candidates.length)];
  const empty = positions.filter((index) => index !== target);
  const decoys = Array.from({ length: 4 }, () => empty.splice(Math.floor(Math.random() * empty.length), 1)[0]);
  return { target, decoys };
}

function readRecord() {
  try {
    return Number(localStorage.getItem(RECORD_KEY)) || 0;
  } catch {
    return 0;
  }
}

export default function PulseGame() {
  const { t } = useI18n();
  const [round, setRound] = useState(null);
  const [now, setNow] = useState(0);
  const [best, setBest] = useState(readRecord);
  const deadline = round?.deadline;
  const score = round?.score ?? 0;
  const record = Math.max(best, score);
  const seconds = deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : DURATION / 1000;
  const active = Boolean(round && seconds > 0);

  useEffect(() => {
    if (!deadline) return;
    const timer = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= deadline) clearInterval(timer);
    }, 80);
    return () => clearInterval(timer);
  }, [deadline]);

  useEffect(() => {
    if (score <= best) return;
    try {
      localStorage.setItem(RECORD_KEY, String(score));
    } catch {
      // The current score remains available when browser storage is disabled.
    }
  }, [score, best]);

  function start() {
    const startTime = Date.now();
    setBest(record);
    setNow(startTime);
    setRound({ deadline: startTime + DURATION, score: 0, streak: 0, lastHit: 0, ...signal() });
  }

  function tap(index) {
    const currentTime = Date.now();
    const nextSignal = signal(round.target);
    setNow(currentTime);
    setRound((current) => {
      if (currentTime >= current.deadline) return current;
      if (index !== current.target) {
        if (!current.decoys.includes(index)) return current;
        return {
          ...current,
          deadline: current.deadline - 2000,
          streak: 0,
          lastHit: 0,
          ...nextSignal,
        };
      }
      const streak = currentTime - current.lastHit < 950 ? current.streak + 1 : 1;
      const bonus = Math.min(4, 1 + Math.floor((streak - 1) / 4));
      return { ...current, score: current.score + bonus, streak, lastHit: currentTime, ...nextSignal };
    });
  }

  return (
    <div className="max-w-lg space-y-4">
      <p className="text-sm text-slate-600 dark:text-slate-300">{t("pulse.instructions")}</p>
      <div className="grid grid-cols-3 gap-2 text-center">
        {[
          ["time", seconds + " s"],
          ["score", score],
          ["best", record],
        ].map(([key, value]) => (
          <div key={key} className="rounded-xl border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs text-slate-600 dark:text-slate-400">{t("pulse." + key)}</p>
            <p className="font-mono text-xl font-bold">{value}</p>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-4 gap-2">
        {Array.from({ length: CELLS }, (_, index) => {
          const target = active && round.target === index;
          const decoy = active && round.decoys.includes(index);
          const tone = target ? "border-cyan-300 bg-cyan-200 text-slate-950"
            : decoy ? "border-fuchsia-500 bg-fuchsia-950 text-fuchsia-200"
            : "border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900";
          return (
            <button
              type="button"
              key={index}
              data-signal={target ? "target" : decoy ? "decoy" : undefined}
              aria-label={(target ? "✦ " : decoy ? "◆ " : "") + t("pulse.cell") + " " + (index + 1)}
              disabled={!target && !decoy}
              onClick={() => tap(index)}
              className={"aspect-square rounded-xl border text-3xl focus-visible:outline-2 focus-visible:outline-indigo-500 " + tone}
            >
              {target ? "✦" : decoy ? "◆" : ""}
            </button>
          );
        })}
      </div>
      {active && round.streak > 1 && <p className="text-sm font-semibold">{t("pulse.combo")} ×{round.streak}</p>}
      {round && !active && <p role="status" className="font-semibold">{t("pulse.finished")} {round.score}</p>}
      {!active && (
        <button type="button" onClick={start} className="gradient-btn rounded-xl px-4 py-2 text-sm font-semibold">
          {t(round ? "games.restart" : "pulse.start")}
        </button>
      )}
    </div>
  );
}
