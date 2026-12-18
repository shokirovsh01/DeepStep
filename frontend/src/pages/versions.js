import {diffLines} from "diff";

export function compare(a,b){
  if(a===b)return [];
  return diffLines(a,b,{timeout:100,maxEditLength:1500}) ||
    [{removed:true,value:a},{added:true,value:b}];
}

export function append(rows,item){
  let size=0;
  return [item,...rows].slice(0,25).filter(row=>{
    size+=row.files.reduce((n,f)=>n+f.code.length,0);
    return size<=2000000;
  });
}

let ready;
export async function access(key,change){
  ready??=new Promise((resolve,reject)=>{
    const request=indexedDB.open("deepstep-studio-history",1);
    request.onupgradeneeded=()=>request.result.createObjectStore("versions");
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
  const db=await ready;
  return new Promise((resolve,reject)=>{
    const tx=db.transaction("versions",change?"readwrite":"readonly");
    const store=tx.objectStore("versions");
    const read=store.get(key);
    let rows;
    read.onsuccess=()=>{
      rows=read.result||[];
      if(change){
        rows=change(rows);
        if(rows.length)store.put(rows,key);
        else store.delete(key);
      }
    };
    tx.oncomplete=()=>resolve(rows);
    tx.onabort=()=>reject(tx.error);
  });
}
