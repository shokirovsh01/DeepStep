import { useState } from "react";
import { useI18n } from "../context/useI18n";
import { connectedTiles, newNetwork, rotateTile, SIDE } from "./networkPuzzle";

const PIPE = [
  "left-1/2 top-0 h-1/2 w-1.5 -translate-x-1/2",
  "left-1/2 top-1/2 h-1.5 w-1/2 -translate-y-1/2",
  "bottom-0 left-1/2 h-1/2 w-1.5 -translate-x-1/2",
  "left-0 top-1/2 h-1.5 w-1/2 -translate-y-1/2",
];

export default function NetworkGame() {
  const { t } = useI18n();
  const [tiles, setTiles] = useState(newNetwork);
  const [moves, setMoves] = useState(0);
  const connected = connectedTiles(tiles);
  const solved = connected.size === tiles.length;

  function turn(index) {
    setTiles((current) => current.map((tile, pos) => pos === index ? rotateTile(tile) : tile));
    setMoves((count) => count + 1);
  }

  function restart() {
    setTiles(newNetwork());
    setMoves(0);
  }

  return (
    <div className="max-w-lg space-y-4">
      <p className="text-sm text-slate-600 dark:text-slate-300">{t("network.instructions")}</p>
      <div className="flex flex-wrap justify-between gap-2 text-sm font-semibold">
        <span role="status">{t("network.connected")} {connected.size} / {tiles.length}</span>
        <span>{t("network.moves")} {moves}</span>
      </div>
      <div className="grid grid-cols-4 gap-px overflow-hidden rounded-2xl border border-slate-700 bg-slate-700">
        {tiles.map((tile, index) => {
          const powered = connected.has(index);
          const color = powered ? "bg-teal-300" : "bg-slate-500";
          const label = index === 0 ? t("network.source") : t("network.tile") + " " + (index + 1);
          return (
            <button
              type="button"
              key={index}
              data-tile={index}
              disabled={solved}
              aria-label={label}
              onClick={() => turn(index)}
              className="relative aspect-square bg-slate-950 hover:bg-slate-900 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-teal-300"
            >
              {PIPE.map((direction, bit) => Boolean(tile & (1 << bit)) && (
                <span key={bit} aria-hidden="true" className={"absolute " + direction + " " + color} />
              ))}
              <span aria-hidden="true" className={"absolute left-1/2 top-1/2 size-4 -translate-1/2 rounded-full " + (index === 0 ? "bg-amber-300" : color)} />
            </button>
          );
        })}
      </div>
      {solved && <p className="font-semibold text-teal-700 dark:text-teal-300">{t("network.solved")}</p>}
      <button type="button" onClick={restart} className="gradient-btn rounded-xl px-4 py-2 text-sm font-semibold">
        {t("network.next")}
      </button>
      <span className="sr-only">{SIDE} × {SIDE}</span>
    </div>
  );
}
