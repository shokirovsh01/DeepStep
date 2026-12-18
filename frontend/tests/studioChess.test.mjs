import test from "node:test";
import assert from "node:assert/strict";
import {lessons,replay} from "../src/games/studioChess.js";
import {Chess} from "chess.js";
for(const [name,moves,,start] of lessons)test(name,()=>{
 const game=replay(moves.split(" "),start);
 assert.equal(game.history().join(" "),moves);
 const roundtrip=new Chess();
 roundtrip.loadPgn(game.pgn());
 assert.equal(roundtrip.fen(),game.fen());
});
