import assert from "node:assert/strict";
import { test } from "node:test";
import { Chess } from "chess.js";
import { analyzePosition } from "./chessEngine.js";

test("recommends immediate mate and leaves the board unchanged", () => {
  const game = new Chess("7k/8/5KQ1/8/8/8/8/8 w - - 0 1");
  const before = game.fen();
  const hint = analyzePosition(game);
  assert.match(hint.move.san, /#$/);
  assert.equal(game.fen(), before);
});

test("flags a move that allows Fool's mate and explains the reply", () => {
  const game = new Chess();
  game.move("f3");
  game.move("e5");
  const review = analyzePosition(game, "g4", 1600);
  assert(review?.allowedMate);
  assert.equal(review.actualReply.san, "Qh4#");
  assert.notEqual(review.move.san, "g4");
  assert.equal(game.history().join(" "), "f3 e5");
});

test("scores a mistake by Black from Black's point of view", () => {
  const game = new Chess();
  for (const move of ["e4", "f6", "d4"]) game.move(move);
  const review = analyzePosition(game, "g5", 1500);
  assert(review?.allowedMate);
  assert.equal(review.actualReply.san, "Qh5#");
  assert.equal(review.move.color, "b");
});

test("checks a recorded mate even when there is no time for a deeper search", () => {
  const game = new Chess();
  game.move("f3");
  game.move("e5");
  const item = analyzePosition(game, "g4", 0, "Qh4#");
  assert(item.avoidsImmediateMate);
  assert.equal(item.actualReply.san, "Qh4#");
  assert.equal(game.history().join(" "), "f3 e5");
});

test("does not flag the chosen recommendation as an error", () => {
  const game = new Chess("7k/8/5KQ1/8/8/8/8/8 w - - 0 1");
  const recommendation = analyzePosition(game);
  assert.equal(analyzePosition(game, recommendation.move.san), null);
});
