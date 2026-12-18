import { Chess } from "chess.js";

const VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const TIME_LIMIT = Symbol("time limit");

function priority(move) {
  const capture = move.captured ? 10 * VALUE[move.captured] - VALUE[move.piece] : 0;
  return capture + (move.promotion ? VALUE[move.promotion] : 0) + (/[+#]$/.test(move.san) ? 50 : 0);
}

function orderedMoves(game) {
  return game.moves({ verbose: true }).sort((a, b) => priority(b) - priority(a));
}

function evaluate(game) {
  let whiteScore = 0;
  const board = game.board();
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const piece = board[row][col];
      if (!piece) continue;
      const center = 3.5 - Math.max(Math.abs(row - 3.5), Math.abs(col - 3.5));
      const advance = piece.color === "w" ? 6 - row : row - 1;
      const position = piece.type === "p" ? advance * 9 + center * 4
        : piece.type === "n" || piece.type === "b" ? center * 14
        : piece.type === "k" ? -center * 10 : center * 3;
      const score = VALUE[piece.type] + position;
      whiteScore += piece.color === "w" ? score : -score;
    }
  }
  return game.turn() === "w" ? whiteScore : -whiteScore;
}

function search(game, depth, alpha, beta, deadline) {
  if (performance.now() >= deadline) throw TIME_LIMIT;
  if (game.isCheckmate()) return -100000 - depth;
  if (game.isInsufficientMaterial() || game.isDrawByFiftyMoves() || game.isThreefoldRepetition()) {
    return 0;
  }
  if (depth === 0) return evaluate(game);

  const moves = orderedMoves(game);
  if (!moves.length) return 0;
  let best = -Infinity;
  for (const move of moves) {
    const score = scoreMove(game, move, depth - 1, alpha, beta, deadline);
    best = Math.max(best, score);
    alpha = Math.max(alpha, score);
    if (alpha >= beta) break;
  }
  return best;
}

function scoreMove(game, move, depth, alpha, beta, deadline) {
  game.move(move);
  try {
    return -search(game, depth, -beta, -alpha, deadline);
  } finally {
    game.undo();
  }
}

export function chooseBotMove(fen, level) {
  const game = new Chess(fen);
  const moves = orderedMoves(game);
  if (!moves.length) return null;

  let best = moves[0];
  if (level === "easy") {
    best = moves[Math.floor(Math.random() * moves.length)];
  } else {
    const hard = level === "hard";
    const deadline = performance.now() + (hard ? 1600 : 500);
    const maxDepth = hard ? 4 : 2;
    for (let depth = 1; depth <= maxDepth; depth++) {
      let bestScore = -Infinity;
      let candidate = best;
      const ordered = [best, ...moves.filter((move) => move !== best)];
      try {
        for (const move of ordered) {
          const score = scoreMove(game, move, depth - 1, bestScore, Infinity, deadline);
          if (score > bestScore) {
            bestScore = score;
            candidate = move;
          }
        }
      } catch (error) {
        if (error !== TIME_LIMIT) throw error;
        break;
      }
      best = candidate;
      if (bestScore >= 100000) break;
    }
  }

  return { from: best.from, to: best.to, promotion: best.promotion };
}

function bestAtDepth(game, moves, depth, deadline) {
  let best = null;
  let score = -Infinity;
  for (const move of moves) {
    const candidate = scoreMove(game, move, depth - 1, score, Infinity, deadline);
    if (candidate > score) {
      best = move;
      score = candidate;
    }
  }
  return { move: best, score };
}

function opponentReply(game, move, depth) {
  game.move(move);
  try {
    if (game.isGameOver()) return null;
    const moves = orderedMoves(game);
    const mate = moves.find((reply) => reply.san.endsWith("#"));
    if (mate) return mate;
    const deadline = performance.now() + 130;
    for (let next = Math.min(depth - 1, 2); next >= 1; next--) {
      try {
        return bestAtDepth(game, moves, next, deadline).move;
      } catch (error) {
        if (error !== TIME_LIMIT) throw error;
      }
    }
    return null;
  } finally {
    game.undo();
  }
}

function mateInOneAfter(game, move) {
  game.move(move);
  try {
    return game.moves({ verbose: true }).find((reply) => reply.san.endsWith("#"));
  } finally {
    game.undo();
  }
}

export function analyzePosition(game, played = null, budget = 800, recordedReply = null) {
  if (game.isGameOver()) return null;
  const moves = orderedMoves(game);
  const actual = played ? moves.find((move) => move.san === played) : null;

  // A played mate in one can be verified directly even if the timed search runs out.
  if (actual && recordedReply?.endsWith("#")) {
    const actualReply = mateInOneAfter(game, actual);
    if (actualReply) {
      const safer = moves.find((move) => move !== actual && !mateInOneAfter(game, move));
      if (!safer) return null;
      return { move: safer, actual, actualReply, allowedMate: true, avoidsImmediateMate: true };
    }
  }

  const deadline = performance.now() + budget;
  let result = null;
  for (let depth = 1; depth <= 3; depth++) {
    try {
      const best = bestAtDepth(game, moves, depth, deadline);
      const actualScore = actual && (actual === best.move
        ? best.score : scoreMove(game, actual, depth - 1, -Infinity, Infinity, deadline));
      result = { ...best, depth, actual, actualScore };
      if (!actual && best.score >= 100000) break;
    } catch (error) {
      if (error !== TIME_LIMIT) throw error;
      break;
    }
  }
  if (!result) return null;

  if (!played) {
    return { ...result, reply: opponentReply(game, result.move, result.depth) };
  }
  if (!actual) return null;

  const difference = result.score - result.actualScore;
  const missedMate = result.score >= 100000 && result.actualScore < 100000;
  const allowedMate = result.actualScore <= -100000 && result.score > -100000;
  if (!missedMate && !allowedMate && (result.depth < 2 || difference < 95 ||
      result.score >= 100000 || result.actualScore <= -100000)) return null;

  return { ...result, difference, missedMate, allowedMate,
    actualReply: opponentReply(game, actual, result.depth),
    reply: opponentReply(game, result.move, result.depth) };
}

