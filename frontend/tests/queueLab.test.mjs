import test from "node:test";
import assert from "node:assert/strict";
import {advance} from "../src/pages/queueLab.js";

test("paused worker, FIFO, retry at tail and completion",()=>{
  const start=[1,2].map(id=>({id,state:"queued",attempt:0,fail:id===1}));
  assert.equal(advance(start,false),start);
  const active=advance(start,true);
  assert.equal(active[0].state,"active");
  assert.equal(advance(active,false),active);
  let jobs=advance(active,true);
  assert.deepEqual(jobs.map(j=>j.state),["queued","retry"]);
  for(let i=0;i<4;i++)jobs=advance(jobs,true);
  assert.deepEqual(jobs.map(j=>[j.id,j.state,j.attempt]),[[2,"done",1],[1,"done",2]]);
});
