import {useEffect} from "react";
import {useLook} from "../pages/usePrefs";
import {createPortal} from "react-dom";
import {useI18n} from "../context/useI18n";
import "./winter.css";

export default function Winter({className}){
 const {look,update}=useLook();
 const on=look.holiday==="winter";
 const {lang}=useI18n();
 const title=({en:"New Year theme",tg:"Ороиши солинавӣ"})[lang]||"Новогоднее оформление";
 useEffect(()=>{
  const root=document.documentElement;
  root.classList.toggle("winter-on",on);
  return ()=>root.classList.remove("winter-on");
 },[on]);
 return <>
 <button type="button" title={title} aria-label={title} aria-pressed={on} className={className+" winter-switch"} onClick={()=>{
  update({holiday:on?"none":"winter"})
 }}>
 <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
 {[0,60,120,180,240,300].map(a=><path key={a} transform={"rotate("+a+" 12 12)"} d="M12 1v8l-2.6 1.5M9 4l3 2.5L15 4"/>)}
 </svg></button>
 {on&&!look.lite&&createPortal(<div className="winter-lights" aria-hidden="true">
 <div className="winter-wire">{Array.from({length:10},(_,i)=><svg key={i} viewBox="0 0 180 24" preserveAspectRatio="none">
 <path d="M0 0 Q90 24 180 0" fill="none" stroke="#356961" strokeWidth="2"/>
 </svg>)}</div>
 {Array.from({length:40},(_,i)=><i key={i} style={{"--bulb":i+.5,left:(i+.5)*2.5+"%",top:i%4===0||i%4===3?2:4,color:["#ffc567","#fc787b","#6cf4c0","#85cfff"][i%4],animationDelay:-i*.47+"s"}}/>)}
 {Array.from({length:54},(_,i)=><b key={i} style={{"--snow-y":(i*31.73%94+4)+"vh",left:(i*37.13)%100+"%",width:2+i%4,animationDuration:10+i%15+"s",animationDelay:-(i*7.07%24)+"s"}}/>)}
 </div>,document.body)}
 </>;
}