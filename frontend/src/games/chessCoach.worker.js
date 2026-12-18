import { Chess } from "chess.js";
import { analyzePosition } from "./chessEngine";

self.onmessage = ({ data }) => {
  try {
    const game = new Chess();
    if (data.kind === "hint") {
      for (const move of data.history) game.move(move);
      self.postMessage({ kind: "hint", analysis: analyzePosition(game) });
      return;
    }

    const findings = [];
    const offset = data.side === "b" ? 1 : 0;
    const total = Math.floor((data.history.length + 1 - offset) / 2);
    let done = 0;
    data.history.forEach((move, index) => {
      if (index % 2 === offset) {
        const analysis = analyzePosition(game, move, 240, data.history[index + 1]);
        if (analysis) findings.push({ ...analysis, number: Math.floor(index / 2) + 1, ply: index, fen: game.fen() });
        self.postMessage({ kind: "progress", done: ++done, total });
      }
      game.move(move);
    });
    self.postMessage({ kind: "review", findings });
  } catch {
    self.postMessage({ kind: "error" });
  }
};
