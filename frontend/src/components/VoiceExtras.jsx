import {useEffect,useRef,useState} from "react";
import {api} from "../api/client";

export function SoundCheck(){
 const [checking,setChecking]=useState(false);
 const [text,say]=useState("");
 const test=useRef(null);
 useEffect(()=>()=>test.current?.(),[]);
 async function check(){
   if(test.current)return;
   let stopped=false,stream,ctx,pc,timer;
   function finish(){
     stopped=true;clearTimeout(timer);stream?.getTracks().forEach(t=>t.stop());
     pc?.close();ctx?.close();test.current=null;
   }
   test.current=finish;setChecking(true);
   say("Скажи несколько слов…");
   try{
     stream=await navigator.mediaDevices.getUserMedia({audio:true});
     if(stopped){stream.getTracks().forEach(t=>t.stop());return}
     ctx=new AudioContext();
     await ctx.resume();
     if(stopped)return;
     const analyser=ctx.createAnalyser();
     ctx.createMediaStreamSource(stream).connect(analyser);
     const samples=new Uint8Array(512);
     let peak=0;
     const sample=()=>{
       if(stopped)return;
       analyser.getByteTimeDomainData(samples);
       peak=Math.max(peak,...samples.map(x=>Math.abs(x-128)));
       say("Микрофон · "+Math.round(peak/1.28)+"% · проверяю TURN…");
       timer=setTimeout(sample,120);
     };
     sample();
     const {ice}=await api("/personal-route/?check=voice");
     if(stopped)return;
     pc=new RTCPeerConnection({iceServers:ice,iceTransportPolicy:"relay"});
     let relay=false;
     pc.onicecandidate=e=>{if(e.candidate?.type==="relay")relay=true};
     pc.createDataChannel("check");
     await pc.setLocalDescription(await pc.createOffer());
     await new Promise(resolve=>setTimeout(resolve,4000));
     if(!stopped)say((peak>2?"Звук есть":"Сигнал слабый, проверь микрофон")+" · "+(relay?"TURN доступен":"Ретранслятор не ответил, попробуй другую сеть"));
   }catch{if(!stopped)say(stream?"Не удалось проверить соединение":"Разреши доступ к микрофону")}
   finally{if(!stopped){finish();setChecking(false)}}
 }
 return <div><button type="button" disabled={checking} className="choice-pill" onClick={check}>Проверить микрофон и сеть</button><p role="status">{text}</p></div>;
}

export function PairPad({incoming,send}){
 const [draft,write]=useState("");
 const [notice,say]=useState("");
 return <details open={!!incoming} className="mt-3">
   <summary>Решать вместе · обмен задачами и решениями</summary>
   {incoming&&<article className="p-3"><strong>{incoming.name}</strong><pre className="whitespace-pre-wrap break-all">{incoming.payload}</pre>
   <button className="choice-pill" onClick={()=>{if(!draft||confirm("Заменить свой черновик?"))write(incoming.payload)}}>Взять за основу</button></article>}
   <textarea className="w-full rounded-xl bg-slate-950 p-3 text-white" rows={5} placeholder="Задача, код или следующий шаг…" value={draft} onChange={e=>write(e.target.value)}/>
   <button className="choice-pill" disabled={!draft.trim()} onClick={()=>{
     if(new TextEncoder().encode(draft).length>2400)return say("Сократи текст до 2400 байт");
     say(send(draft)?"Отправлено участникам комнаты":"Нет связи с комнатой");
   }}>Поделиться с комнатой</button><small role="status">{notice}</small>
 </details>
}