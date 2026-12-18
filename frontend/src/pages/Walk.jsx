import {useRef,useEffect,useState} from "react";

export function Explorer({x}){
 return <g transform={"translate("+x+" 292)"} stroke="#10152c" strokeWidth="2" fill="#e8f3ff">
 <ellipse rx="20" ry="4" fill="#050918" opacity=".65"/>
 <path d="M-9-19V-2H-1V-18M2-19V-2H11V-19" strokeWidth="3"/>
 <rect x="-15" y="-36" width="26" height="21" rx="6"/>
 <path stroke="var(--sun)" strokeWidth="5" d="M-12-30L-16-19M10-30L17-24"/>
 <circle cy="-44" r="14"/><rect x="-9" y="-51" width="21" height="13" rx="6" fill="#183957"/>
 <path d="M-5-48H6" stroke="#b5efff"/><circle cy="-26" r="4" fill="var(--sun)"/>
 </g>;
}

export function Walk({position,move,exit,still,world,log,save}){
 const press=useRef(0);
 const [direction,go]=useState(0);
 const [miss,fail]=useState(false);
 const [task]=useState(()=>{
  const a=3+Math.floor(Math.random()*12),b=2+Math.floor(Math.random()*6);
  return Math.random()<.5?[a+" × "+b,a*b]:[a+" + "+b,a+b];
 });
 useEffect(()=>{
  function steer(e){
   if((e.type==="keydown"&&e.target.closest("input"))||e.altKey||e.metaKey||e.ctrlKey)return;
   const d=({ArrowLeft:-1,KeyA:-1,ArrowRight:1,KeyD:1})[e.code];
   if(!d)return;
   e.preventDefault();
   if(e.type==="keyup")go(0);
   else if(still){if(!e.repeat)move(x=>Math.max(0,Math.min(2,x+d*.5)))}
   else go(d);
  }
  const stop=()=>go(0);
  window.addEventListener("keydown",steer);window.addEventListener("keyup",steer);window.addEventListener("blur",stop);
  return ()=>{window.removeEventListener("keydown",steer);window.removeEventListener("keyup",steer);window.removeEventListener("blur",stop)};
 },[move,still]);
 useEffect(()=>{
  if(!direction)return;
  let frame,last;
  function step(now){
   const delta=Math.min(50,now-(last??now))*.00065;
   last=now;
   move(x=>Math.max(0,Math.min(2,x+direction*delta)));
   frame=requestAnimationFrame(step);
  }
  frame=requestAnimationFrame(step);
  return ()=>cancelAnimationFrame(frame);
 },[direction,move]);
 const cleared=log.stable?.includes(world.id);
 const close=Math.abs(position-.5)<.16;
 return <div className="walk17">
 <small>{world.name} · {Math.round(position*100)} м / 200 м</small>
 <div>{[-1,1].map(d=><button key={d} style={{touchAction:"none",userSelect:"none"}}
 onPointerDown={e=>{press.current=performance.now();if(!still){e.currentTarget.setPointerCapture(e.pointerId);go(d)}}}
 onPointerUp={()=>go(0)} onPointerCancel={()=>go(0)} onLostPointerCapture={()=>go(0)}
 onClick={e=>{
 if(!still&&e.detail&&performance.now()-press.current>220)return;
 move(x=>Math.max(0,Math.min(2,(Math.round(x*2)+d)/2)));
 }}>
 {d<0?"← Влево":"Вправо →"}</button>)}</div>
 {cleared?<p>Аномалия стабилизирована ✓</p>:close?<form onSubmit={e=>{
 e.preventDefault();
 if(Number(e.currentTarget.elements.wave.value)!==task[1])return fail(true);
 save({stable:[...(log.stable||[]),world.id]});
 }}>
 <label>Настрой частоту · {task[0]} = ?<input aria-label="Частота" required name="wave" inputMode="numeric"/></label>
 <button>Стабилизировать</button>{miss&&<small role="alert">Частота не совпала. Попробуй ещё раз.</small>}</form>:<p>Сигнал на отметке 50 м · {position<.5?"вправо →":"← влево"}</p>}
 <button onClick={exit}>К роверу · ближайший объект</button>
 </div>;
}
