import test from "node:test";
import assert from "node:assert/strict";
import { moduleGraph } from "../src/sandbox/moduleGraph.js";

const graph = sources=>moduleGraph(Object.entries(sources).map(([name,code])=>({name,code})),"src/main.js");
test("Relative imports, re-exports, duplicate imports and unreachable sources",async()=>{
 const items=await graph({
   "src/main.js":"// import './missing'\nimport {x} from '../lib';import '../lib/index.js';",
   "lib/index.js":"export {x} from './n';",
   "lib/n.js":"export const x=42",
   "bad.js":"import './missing'",
 });
 assert.deepEqual(items.map(m=>m.name),["lib/n.js","lib/index.js","src/main.js"]);
 assert.equal(items.at(-1).links.length,2);
});
test("Missing modules, cycles and non-project paths",async()=>{
 await assert.rejects(graph({"src/main.js":"import './absent'"}),/не найден/);
 await assert.rejects(graph({"src/main.js":"import './b'","src/b.js":"import './main'"}),/Циклический/);
 await assert.rejects(graph({"src/main.js":"import '../../outside'"}),/пределы/);
 await assert.rejects(graph({"src/main.js":"import 'package'"}),/относительный/);
});
test("Literal dynamic imports use quoted replacement",async()=>{
 const items=await graph({"src/main.js":"await import('./side.js')","src/side.js":"export default 7"});
 assert.equal(items.at(-1).links[0].quoted,true);
});