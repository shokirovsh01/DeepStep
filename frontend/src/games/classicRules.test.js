import test from "node:test";
import assert from "node:assert/strict";
import {advance,tournament,replay,standings,puzzles,jumps,jump,draughts,four,crossMoves,crossPlay,sudoku,range,naval,fire} from "./classicRules.js";
test("mate in one",()=>{
 for(const moves of puzzles)assert.ok(replay({moves}).moves().some(m=>m.endsWith("#")),moves.join(" "));
});
test("round robin, checkmate, restoration, draw and finality",()=>{
 let s=tournament(["a","b","c"]);
 for(const m of ["f3","e5","g4","Qh4#"])s=advance(JSON.parse(JSON.stringify(s)),m);
 assert.deepEqual(s.games[0].result,[0,1]);
 for(const m of ["Nf3","Nf6","Ng1","Ng8","Nf3","Nf6","Ng1","Ng8"])s=advance(s,m);
 assert.deepEqual(s.games[1].result,[.5,.5]);
 s=advance(s,"resign");
 assert.equal(advance(s,"draw"),s);
 assert.equal(standings(s).reduce((n,r)=>n+r.points,0),3);
});
test("forced multiple capture and promotion",()=>{
 const s=draughts();
 s.board.fill(0);s.board[51]=1;s.board[44]=-1;s.board[28]=-1;s.board[10]=-1;
 assert.equal(jumps(s).length,1);
 let x=jump(s,jumps(s)[0]);assert.equal(x.chain,37);
 x=jump(x,jumps(x)[0]);assert.equal(x.chain,19);
 x=jump(x,jumps(x)[0]);assert.equal(x.board[1],2);assert.equal(x.winner,1);
});
test("four active sides, elimination",()=>{
 let s=four();
 assert.equal(s.board.filter(Boolean).length,64);
 for(let i=0;i<4;i++){assert.equal(s.turn,i);s=crossPlay(s,crossMoves(s)[0])}
 const target=s.board.findIndex(p=>p?.side===1&&p.piece==="K");
 s.board[target+1]={side:0,piece:"R"};
 s=crossPlay(s,crossMoves(s).find(m=>m.to===target));
 assert.equal(s.turn,2);assert.ok(!s.board.some(p=>p?.side===1));
});
test("sudoku transforms preserve rows, columns and boxes",()=>{
 for(let k=0;k<25;k++){
 const {solution,fixed}=sudoku();
 assert.ok(fixed.every((x,i)=>!x||x===solution[i]));
 for(const i of range(9))for(const index of [j=>9*i+j,j=>9*j+i,j=>27*Math.floor(i/3)+3*(i%3)+Math.floor(j/3)*9+j%3])
 assert.equal(new Set(range(9).map(j=>solution[index(j)])).size,9);
 }
});
test("fleet placement, hits, duplicate shots",()=>{
 for(let k=0;k<25;k++){
 let s=naval();
 assert.equal(new Set(s.enemy.flat()).size,20);
 for(const n of s.enemy.flat()){s=fire(s,n);assert.equal(fire(s,n),s)}
 assert.equal(s.done,"Победа");assert.equal(s.incoming.length,0);
 }
});

test("flying kings draw after repetition",()=>{
 let s=draughts();
 s.board.fill(0);s.board[56]=2;s.board[1]=-2;
 s.seen={[s.board.join()+":1"]:1};
 for(let i=0;i<2;i++)for(const to of [49,8,56,1]){
  const move=jumps(s).find(m=>m.to===to);
  assert.ok(move);s=jump(s,move);
 }
 assert.equal(s.draw,true);
});
