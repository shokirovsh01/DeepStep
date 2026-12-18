import {useCallback,useEffect,useRef,useState} from "react";
import {access,append} from "./versions";

export function useVersions(key){
  const [view,set]=useState({});
  const current=useRef(key);
  const transact=useCallback(async change=>{
    try{
      const rows=await access(key,change);
      if(current.current===key)set({key,rows});
      return true;
    }catch{
      if(current.current===key)set(prev=>({...prev,key,rows:prev.key===key?prev.rows:[],error:"История недоступна. Проверь место и разрешения браузера."}));
      return false;
    }
  },[key]);
  useEffect(()=>{
    current.current=key;
    queueMicrotask(()=>{if(current.current===key)transact()});
    return ()=>{current.current=null};
  },[key,transact]);
  function record(files,active,label,output=""){
    if(files.reduce((n,f)=>n+f.code.length,0)>2000000){
      set({key,error:"Проект слишком большой для истории."});
      return Promise.resolve(false);
    }
    const item={id:crypto.randomUUID?.() || Date.now()+"-"+Math.random(),time:Date.now(),files,active,label,output:String(output).slice(0,4000)};
    return transact(rows=>append(rows,item));
  }
  return {record,rows:view.key===key?view.rows||[]:[],error:view.key===key?view.error:"",clear:()=>transact(()=>[])};
}
