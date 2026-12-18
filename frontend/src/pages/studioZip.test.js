import {test} from "node:test";
import assert from "node:assert/strict";
import {unzipSync,strFromU8} from "fflate";
import {studioZip} from "./studioZip.js";
test("studio project round trip",()=>{
 const files=["index.html","style.css","app.js","second.css","lib.js","empty.js"].map((name,i)=>({name,code:i===5?"":"Привет "+i}));
 const entries=unzipSync(studioZip(files));
 assert.equal(Object.keys(entries).length,files.length);
 const page=strFromU8(entries["DeepStep/index.html"]);
 assert.ok(page.includes(files[0].code));
 for(const f of files.slice(1)){
   assert.equal(strFromU8(entries["DeepStep/"+f.name]),f.code);
   assert.ok(page.includes("./"+f.name));
 }
 assert.ok(page.indexOf("app.js")<page.indexOf("lib.js"));
 assert.throws(()=>studioZip([...files,{name:"../test.js",code:""}]));
});