import {test} from "node:test";
import assert from "node:assert/strict";
import {initial,terminal,rest,instrument} from "../src/pages/devEngine.js";

test("Git captures staged snapshot, independent of working directory",()=>{
 const s=initial();
 assert.throws(()=>terminal(s,"git status"));
 terminal(s,"git init");
 terminal(s,"git add .");
 terminal(s,"echo 2 > main.py");
 terminal(s,"git commit -m first");
 assert.match(terminal(s,"git show 1"),/Hello/);
 assert.equal(terminal(s,"cat main.py"),"2\n");
 assert.throws(()=>terminal(s,"git commit -m empty"));
});
test("filesystem stays local",()=>{
 const s=initial();
 terminal(s,"mkdir lab");
 terminal(s,"cd lab");
 terminal(s,"echo hello > notes");
 assert.equal(terminal(s,"cat ../lab/notes"),"hello\n");
 assert.throws(()=>terminal(initial(),"cat /lab/notes"));
 assert.throws(()=>terminal(s,"cat /etc/passwd"));
 assert.equal(terminal(s,"cd ../../.."),"/");
});
test("image uses build snapshot",()=>{
 const s=initial();
 assert.throws(()=>terminal(s,"docker run demo"));
 terminal(s,"docker build -t demo .");
 terminal(s,"echo changed > main.py");
 assert.match(terminal(s,"docker run demo").code,/Hello/);
 terminal(s,"docker build -t demo .");
 assert.equal(terminal(s,"docker run demo").code,"changed\n");
});
test("API handles malformed JSON, missing items and CRUD",()=>{
 assert.equal(rest([],"POST","/items","{",1)[0],400);
 assert.equal(rest([],"POST","/items","{}",1)[0],422);
 const [,item,rows]=rest([],"POST","/items",'{"id":44,"name":"Mars"}',1);
 assert.equal(item.id,1);
 assert.equal(rest(rows,"GET","/items/1")[1].name,"Mars");
 assert.equal(rest(rows,"GET","/items/2")[0],404);
 assert.equal(rest(rows,"DELETE","/items")[0],405);
 assert.equal(rest(rows,"PATCH","/items/1",'{"name":"Venus"}')[1].name,"Venus");
 assert.deepEqual(rest(rows,"DELETE","/items/1")[2],[]);
});
test("unsupported multiline programs are rejected",()=>{
 assert.throws(()=>instrument('x = """multi\nline"""'));
});
