import test from "node:test";
import assert from "node:assert/strict";
import {cleanPath,initial,openFile,closeFile,renameFile,tree,valid} from "../src/pages/fileState.js";

test("File paths and collisions",()=>{
 assert.equal(cleanPath("урок/main","python",[]),"урок/main.py");
 for(const name of ["../main","/bad","a//b","file.js","main.py/foo","MAIN.PY","main.py",""])
   assert.throws(()=>cleanPath(name,"python",["main.py"]));
});
test("Closing, moving and deleting keep the selected file valid",()=>{
 const base=initial({id:"python",sample:"print(42)"});
 const next=openFile({...base,files:[...base.files,{name:"test.py",code:"x"}]},"test.py");
 const moved=renameFile(next,"src/test.py");
 assert.equal(tree(moved.files).get("src").get("test.py"),"src/test.py");
 const closed=closeFile(moved,moved.active);
 assert.equal(closed.active,"main.py");
 assert.equal(closed.files[1].code,"x");
 assert.deepEqual(closeFile(moved,moved.active,true),base);
 assert.equal(valid(JSON.parse(JSON.stringify(closed)),"python"),true);
 assert.equal(valid({...closed,tabs:["gone.py"]},"python"),false);
 assert.equal(valid({...closed,files:[]},"python"),false);
});