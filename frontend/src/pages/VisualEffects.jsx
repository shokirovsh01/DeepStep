import {reducedMotionQuery} from "../motion";
import {useLayoutEffect} from "react";
import {useLocation} from "react-router-dom";
import {useLook} from "./usePrefs";

export default function VisualEffects(){
 const {look}=useLook();
 const {forceMotion,palette,frame,light,transition,motion,holiday,cursor,lite}=look;
 const {pathname}=useLocation();
 useLayoutEffect(()=>{
   const html=document.documentElement;
   html.toggleAttribute("data-force-motion",!!forceMotion);
   Object.assign(html.dataset,{palette,frame,light33:light,motion33:lite?"off":motion,holiday,cursor33:lite?"native":cursor,lite33:String(lite)});
 },[forceMotion,palette,frame,light,motion,holiday,cursor,lite]);
 useLayoutEffect(()=>{
   const main=document.getElementById("main-content");
   if(!main?.animate||lite||transition==="none"||motion==="off"||reducedMotionQuery().matches)return;
   const first=transition==="slide"&&motion==="full"?{opacity:.55,transform:"translateY(12px)"}:{opacity:.55};
   const effect=main.animate([first,{opacity:1,transform:"none"}],{duration:motion==="calm"?140:280,easing:"ease-out"});
   return ()=>effect.cancel();
 },[pathname,transition,motion,lite]);
 if(lite||!["spring","festival"].includes(holiday))return null;
 return <div className="festival33" aria-hidden="true">{Array.from({length:14},(_,i)=>
   <i key={i} style={{left:(i*7+2)+"%",animationDelay:-i*1.3+"s",top:(i%3)*5+"px"}}>{holiday==="spring"?"✿":"✦"}</i>)}</div>;
}
