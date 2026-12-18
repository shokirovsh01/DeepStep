import init from "sql.js";
import wasm from "sql.js/dist/sql-wasm.wasm?url";

const ready=init({locateFile:()=>wasm});
let db;
self.onmessage=async({data})=>{
  try{
    const SQL=await ready;
    if(data.action==="restore"){
      const next=new SQL.Database(data.bytes);
      db?.close();
      db=next;
      data="";
    }
    db??=new SQL.Database();
    if(data.action==="save"||data.action==="download"){
      self.postMessage({action:data.action,bytes:db.export()});
      return;
    }
    const results=[];
    let budget=100000;
    let truncated=false;
    const stepping=data.action==="step";
    const statements=db.iterateStatements(stepping?data.sql:data);
    let step;
    for(const stmt of statements){
      if(stepping)step={sql:stmt.getSQL(),remaining:statements.getRemainingSQL()};
      const values=[];
      const columns=stmt.getColumnNames();
      while(stmt.step()){
        if(values.length>=200 || budget<=0){truncated=true;continue}
        const row=stmt.get().map(value=>{
          if(value instanceof Uint8Array)return "[BLOB "+value.length+"]";
          if(typeof value==="string" && value.length>2000){truncated=true;return value.slice(0,2000)+"…"}
          return value;
        });
        budget-=JSON.stringify(row).length;
        values.push(row);
      }
      if(columns.length){
        if(results.length<12)results.push({columns,values});
        else truncated=true;
      }
      if(stepping)break;
    }
    if(stepping&&!step){
      self.postMessage({finished:true});
      return;
    }
    const tables=db.exec("SELECT name FROM sqlite_schema WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY name LIMIT 50");
    const names=tables[0]?.values.flat()||[];
    const schema=names.map(name=>{
      const key="'"+name.replaceAll("'","''")+"'";
      return {name, columns:db.exec("PRAGMA table_info("+key+")")[0]?.values.map(r=>r[1]+" "+r[2]+(r[5]?" 🔑":""))||[],
        links:db.exec("PRAGMA foreign_key_list("+key+")")[0]?.values.map(r=>r[3]+" → "+r[2]+"."+(r[4]||"PK"))||[]};
    });
    self.postMessage({results,truncated,tables:names,schema,step});
  }catch(error){self.postMessage({error:error.message})}
};

