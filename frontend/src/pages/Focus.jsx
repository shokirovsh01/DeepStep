import {useState,useEffect} from "react";
import {useAuth} from "../context/useAuth";
import SpaceRadio from "../components/SpaceRadio";
import {read} from "./skillData";
import sky from "../assets/deepstep-nebula.webp";

export default function Focus(){
  const {user,loading}=useAuth();
  return loading?null:<Clock key={user?.username} storage={"ds-focus:"+(user?.username||":guest")}/>;
}

function Clock({storage}){
  const fresh=(minutes,rest=false)=>({minutes,rest,remaining:minutes*60,end:0});
  const [state,set]=useState(()=>{
    const data=read(storage,null);
    if(data && [5,15,25,50].includes(data.minutes) && data.rest===(data.minutes===5)
      && [data.end,data.sessions,data.total,data.remaining].every(v=>Number.isSafeInteger(v)&&v>=0)
      && data.remaining<=data.minutes*60 && data.remaining>0)return data;
    return {...fresh(25),sessions:0,total:0};
  });
  const [now,tick]=useState(Date.now);
  const [saved,save]=useState(true);
  const {end,remaining,minutes,rest}=state;
  const left=end?Math.max(0,Math.ceil((end-now)/1000)):remaining;
  useEffect(()=>{
    try{localStorage.setItem(storage,JSON.stringify(state))}catch{queueMicrotask(()=>save(false))}
  },[storage,state]);
  useEffect(()=>{
    if(!end)return;
    const refresh=()=>{
      const time=Date.now();
      tick(time);
      if(time>=end)set(s=>s.end!==end?s:{...s,...fresh(s.rest?25:5,!s.rest),
        sessions:s.sessions+Number(!s.rest),total:s.total+(s.rest?0:s.minutes)});
    };
    refresh();
    const timer=setInterval(refresh,500);
    document.addEventListener("visibilitychange",refresh);
    return ()=>{
      clearInterval(timer);
      document.removeEventListener("visibilitychange",refresh);
    };
  },[end]);
  const display=[Math.floor(left/60),left%60].map(n=>String(n).padStart(2,"0")).join(":");
  return <section className="rounded-3xl p-6 text-center text-white space-y-5" style={{background:"linear-gradient(#06091b88,#080c22ee),url("+sky+") center/cover"}}>
    <h1 className="text-3xl font-bold">Режим концентрации</h1>
    <p role="status">{rest?"Перерыв · дай глазам отдохнуть":"Учебная сессия"}</p>
    <div style={{maxWidth:270,aspectRatio:"1",padding:7,margin:"1rem auto",borderRadius:"50%",background:"conic-gradient(#92efff "+left/(minutes*60)*100+"%,#ffffff18 0)",boxShadow:"0 0 52px #83acf644"}}>
      <div style={{height:"100%",borderRadius:"50%",display:"grid",placeItems:"center",background:"radial-gradient(at 30% 20%,#42417c,#070d24 75%)"}}>
        <time className="text-5xl font-bold tabular-nums">{display}</time>
      </div>
    </div>
    <div className="flex flex-wrap justify-center gap-2">
      {[15,25,50,5].map(m=><button className="choice-pill" disabled={!!end} aria-pressed={minutes===m} key={m}
        onClick={()=>set({...state,...fresh(m,m===5)})}>{m===5?"Перерыв":m+" мин"}</button>)}
    </div>
    <div className="flex justify-center flex-wrap gap-3">
      <button className="gradient-btn rounded-xl px-5 py-3" onClick={()=>{
        const time=Date.now();tick(time);
        if(end&&time>=end)return;
        set({...state,remaining:end?Math.ceil((end-time)/1000):left,end:end?0:time+left*1000});
      }}>{end?"Пауза":left===minutes*60?"Начать":"Продолжить"}</button>
      <button className="choice-pill" onClick={()=>set({...state,...fresh(minutes,rest)})}>Сбросить</button>
      <SpaceRadio className="choice-pill"/>
    </div>
    <p>Завершено сессий · {state.sessions}　В фокусе · {state.total} мин</p>
    <small>{saved?"Статистика на этом устройстве":"Хранилище недоступно"}</small>
  </section>;
}
