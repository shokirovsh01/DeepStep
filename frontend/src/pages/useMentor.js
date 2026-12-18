import {useEffect,useState} from "react";
import {useAuth} from "../context/useAuth";
import {api} from "../api/client";

export const mentors={
  lumi:{name:"Луми",style:"Объясняй дружелюбно, через знакомые примеры.",label:"Примеры",hue:0},
  nova:{name:"Нова",style:"Поддержи ученика, объясняй спокойно, по одному маленькому шагу.",label:"Поддержка",hue:105},
  atlas:{name:"Атлас",style:"Будь точным и кратким. Предложи проверку результата.",label:"Практика",hue:220}
};

export function useMentor(){
  const {user}=useAuth();
  const name=user?.username;
  const [data,set]=useState(null);
  useEffect(()=>{
    if(!name)return;
    const controller=new AbortController();
    api("/mentor/",{signal:controller.signal}).then(r=>{
      if(!controller.signal.aborted)set({...r,name});
    }).catch(()=>{if(!controller.signal.aborted)set({name,error:true})});
    return ()=>controller.abort();
  },[name]);
  const current=data?.name===name?data:null;
  const settings=current?.settings;
  return {data:current,settings,mentor:mentors[settings?.mentor]||mentors.lumi,
    update:settings=>set(old=>({...old,settings}))};
}

