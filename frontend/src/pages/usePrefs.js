import {useEffect,useState} from "react";
import {useAuth} from "../context/useAuth";
export const defaults={links:[1,2,3,4],keys:["1","2","3","4"],hand:"",reading:false,sound:"",compact:false,look:{}};
export function read(key,fallback){
 try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}
}
export function usePrefs(){
 const {user}=useAuth();
 const key="ds-view24:"+JSON.stringify(user?.username??null);
 const [,refresh]=useState(0);
 useEffect(()=>{
  const event=()=>refresh(x=>x+1);
  window.addEventListener("prefs24",event);window.addEventListener("storage",event);
  return ()=>{window.removeEventListener("prefs24",event);window.removeEventListener("storage",event)};
 },[]);
 const prefs={...defaults,...read(key,{})};
 function change(patch){
  try{localStorage.setItem(key,JSON.stringify({...prefs,...patch}));window.dispatchEvent(new Event("prefs24"))}
  catch{alert("Браузер запретил сохранение настроек.")}
 }
 return {prefs,change,user};
}

export const baseLook={forceMotion:false,palette:"classic",frame:"orbit",light:"soft",transition:"fade",motion:"full",holiday:"none",cursor:"native",lite:false};
export function appearance(prefs){
 const look={...baseLook,...prefs.look};
 if(!prefs.look?.holiday){
   try{if(localStorage.getItem("deepstep.winter.v1")==="on")look.holiday="winter"}catch{/* storage disabled */}
 }
 return look;
}
export function useLook(){
 const {prefs,change}=usePrefs();
 const look=appearance(prefs);
 function update(patch){
   const next={...look,...patch};
   if(patch.forceMotion){next.lite=false;next.motion="full"}
   if(next.lite||next.motion!=="full")next.forceMotion=false;
   change({look:next});
 }
 return {look,update};
}
