import init from "sql.js";
import wasm from "sql.js/dist/sql-wasm.wasm?url";
import {tables,tasks} from "./sqlTasks";

const engine=init({locateFile:()=>wasm});
function query(db,sql){
  const stmt=db.prepare(sql);
  try{
    const columns=stmt.getColumnNames(),values=[];
    if(columns.length>30)throw Error("Выбери не больше 30 столбцов.");
    while(stmt.step()){
      if(values.length>=100)throw Error("Слишком много строк. Добавь LIMIT 100.");
      const row=stmt.get();
      if(row.some(v=>typeof v==="object"&&v!==null||typeof v==="string"&&v.length>1000))throw Error("Используй короткие текстовые или числовые значения.");
      values.push(row);
    }
    return {columns,values};
  }finally{stmt.free()}
}
function run(SQL,sql,index,extra){
  const db=new SQL.Database();
  try{
    db.run("CREATE TABLE pilots(id INTEGER PRIMARY KEY,name TEXT,xp INTEGER); CREATE TABLE flights(id INTEGER PRIMARY KEY,pilot_id INTEGER,planet TEXT,minutes INTEGER)");
    for(const table of tables)for(const row of table.values)db.run("INSERT INTO "+table.name+" VALUES ("+row.map(()=>"?").join(",")+")",row);
    if(extra)db.run("UPDATE pilots SET xp=85 WHERE id=1; INSERT INTO pilots VALUES(6,'Ян',300),(7,'Сана',220); INSERT INTO flights VALUES(7,5,'Марс',10),(8,5,'Юпитер',50)");
    db.run("PRAGMA query_only=ON");
    const expected=query(db,tasks[index][3]),result=query(db,sql);
    const rows=data=>{
      const list=data.values.map(row=>JSON.stringify(row));
      return JSON.stringify(tasks[index][4]?list:list.sort());
    };
    return {...result,ok:result.columns.length===expected.columns.length&&rows(result)===rows(expected)};
  }finally{db.close()}
}
self.onmessage=async({data:{sql,index}})=>{
  try{
    const SQL=await engine;
    self.postMessage({ready:true});
    const text=sql.trim().replace(/;$/,"");
    if(!/^(SELECT|WITH)\b/i.test(text)||text.includes(";")||text.includes("\0"))throw Error("Введи один запрос SELECT или WITH без комментариев перед ним.");
    const result=run(SQL,text,index,false);
    if(result.ok&&!run(SQL,text,index,true).ok){result.ok=false;result.extra=true}
    self.postMessage(result);
  }catch(error){self.postMessage({error:error.message})}
};
