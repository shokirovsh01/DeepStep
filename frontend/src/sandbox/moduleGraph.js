import {init,parse} from "es-module-lexer";

export function resolveModule(parent,specifier,files){
  if(!/^\.\.?\//.test(specifier))throw Error("Укажи относительный путь к модулю: "+specifier);
  const parts=parent.split("/").slice(0,-1);
  for(const part of specifier.split("/")){
    if(part==="."||!part)continue;
    if(part===".."){
      if(!parts.length)throw Error("Путь выходит за пределы проекта: "+specifier);
      parts.pop();
    }else parts.push(part);
  }
  const path=parts.join("/");
  for(const name of [path,path+".js",path+"/index.js"])if(files.has(name))return name;
  throw Error(parent+" — файл не найден: "+specifier);
}

// Only parse reachable sources. Their code executes exclusively inside the sandbox worker.
export async function moduleGraph(files,entry){
  await init;
  const source=new Map(files.map(f=>[f.name,f.code]));
  const visited=new Set(),stack=new Set(),graph=[];
  function visit(name){
    if(stack.has(name))throw Error("Циклический импорт: "+[...stack,name].join(" → "));
    if(visited.has(name))return;
    stack.add(name);
    const code=source.get(name);
    let imports;
    try{[imports]=parse(code,name)}
    catch{throw Error("Проверь синтаксис модуля "+name)}
    const links=[];
    for(const {n,s,e,d} of imports){
      if(d===-2)continue;
      if(typeof n!=="string")throw Error("Для import() укажи строку с путём к файлу в "+name);
      const target=resolveModule(name,n,source);
      visit(target);
      links.push({start:s,end:e,target,quoted:d>=0});
    }
    graph.push({name,code,links:links.reverse()});
    stack.delete(name);
    visited.add(name);
  }
  visit(entry);
  return graph;
}
