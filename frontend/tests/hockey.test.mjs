import test from "node:test";
import assert from "node:assert/strict";
import {match,step} from "../src/games/hockey.js";

test("goal, serve and final score",()=>{
  const g=match();
  for(let i=0;i<6;i++){
    g.delay=0;Object.assign(g.puck,{y:1,vy:-400});
    step(g,0);
    assert.deepEqual(g.score,[Math.min(i+1,5),0]);
    if(i<5)assert.equal(g.puck.y,300);
  }
});
test("boards and paddle collisions",()=>{
  const g=match();g.delay=0;
  Object.assign(g.puck,{x:40,y:13,vy:-400});step(g,0);
  assert.ok(g.puck.vy>0);
  Object.assign(g.puck,{x:180,y:473,vy:400});step(g,0);
  assert.ok(g.puck.vy<0);
});
test("players stay on their halves",()=>{
  const g=match();
  g.paddles[0].ty=-100;g.paddles[1].ty=800;
  for(let i=0;i<100;i++)step(g,0);
  assert.equal(g.paddles[0].y,326);assert.equal(g.paddles[1].y,274);
});
