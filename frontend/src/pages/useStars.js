import {useEffect,useState} from "react";
import {api} from "../api/client";
import {map,read} from "./skillData";
import topics from "./lessonBank";

const lessons = Object.values(topics).flatMap(t=>t.lessons.map(l=>l.id));
export function useStars(username){
  const key="deepstep-lessons:"+(username||":local");
  const [revision,bump]=useState(0);
  const [status,setStatus]=useState("");
  useEffect(()=>{
    if(username)return;
    const refresh=()=>bump(v=>v+1);
    window.addEventListener("deepstep:guest-migrated",refresh);
    return ()=>window.removeEventListener("deepstep:guest-migrated",refresh);
  },[username]);
  useEffect(()=>{
    if(!username){
      // Older guest sessions stored lesson ids under "guest".
      const old=read("deepstep-lessons:guest",[]);
      const saved=read(key,[]);
      if(Array.isArray(old)&&Array.isArray(saved)&&old.some(id=>!saved.includes(id))){
        try{
          localStorage.setItem(key,JSON.stringify([...new Set([...saved,...old])]));
          window.dispatchEvent(new Event("deepstep:guest-migrated"));
        }catch{/* Storage is optional in guest mode. */}
      }
      return;
    }
    const controller=new AbortController();
    const local=()=>{
      const ids=read(key,[]);
      return lessons.filter(id=>Array.isArray(ids)&&ids.includes(id));
    };
    async function sync(){
      const completed=new Set(local());
      for(const [id,skill] of Object.values(map).flat()){
        const p=skill&&read("deepstep-adaptive:"+username+":"+skill,null);
        if(p?.total>=4&&p.correct/p.total>=.75)completed.add(id);
      }
      try{
        const result=await api("/study-stars/",{method:"POST",body:{username,completed:[...completed]},signal:controller.signal});
        if(controller.signal.aborted)return;
        const current=local();
        const merged=[...new Set([...current,...result.completed.filter(id=>lessons.includes(id))])];
        if(merged.length!==current.length){
          localStorage.setItem(key,JSON.stringify(merged));
          bump(v=>v+1);
        }
        setStatus("Прогресс синхронизирован");
      }catch{
        if(!controller.signal.aborted)setStatus("Синхронизация недоступна. Повторим при подключении или открытии уроков.");
      }
    }
    sync();
    window.addEventListener("online",sync);
    window.addEventListener("focus",sync);
    window.addEventListener("lesson-finished",sync);
    return ()=>{
      controller.abort();
      window.removeEventListener("focus",sync);
      window.removeEventListener("online",sync);
      window.removeEventListener("lesson-finished",sync);
    };
  },[key,username]);
  return {key,revision,status:username?status:"Гостевой прогресс хранится в браузере"};
}

export function downloadLessons(subject){
  const {lessons,name}=topics[subject];
  const file=new Blob([name+"\n\n"+lessons.map(l=>l.title+"\n"+l.theory).join("\n\n")],{type:"text/plain;charset=utf-8"});
  const link=document.createElement("a");
  link.href=URL.createObjectURL(file);
  link.download="DeepStep-"+subject+".txt";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
