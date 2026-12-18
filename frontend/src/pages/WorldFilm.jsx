import {useRef,useState,useEffect} from "react";

function frame(canvas,months,year,t){
 const ctx=canvas.getContext("2d"),w=960,h=540;
 const index=Math.min(months.length,Math.floor(t/3)),phase=t/3-index;
 const current=months[index];
 const total=months.reduce((a,b)=>({right:a.right+b.right,total:a.total+b.total,xp:a.xp+b.xp}),{right:0,total:0,xp:0});
 const m=current||total;
 const light=ctx.createRadialGradient(820,380,0,820,380,680);
 light.addColorStop(0,"#49418b");light.addColorStop(1,"#080e27");
 ctx.fillStyle=light;ctx.fillRect(0,0,w,h);
 for(let i=0;i<210;i++){
  ctx.fillStyle="#b5dafe99";
  ctx.fillRect((i*i*19.51+t*(i%9+2))%w,(i*79.21)%h,2,2);
 }
 const x=782,y=261,r=119+phase*18;
 const globe=ctx.createRadialGradient(x-55,y-70,5,x,y,r);
 globe.addColorStop(0,"#fff");globe.addColorStop(.25,index%2?"#78e0ee":"#ffca92");globe.addColorStop(.85,"#241d60");globe.addColorStop(1,"#100f32");
 ctx.fillStyle=globe;ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fill();
 ctx.beginPath();ctx.ellipse(x,y,r*1.44,r*.28,-.46,0,Math.PI);ctx.strokeStyle="#fad6b1";ctx.lineWidth=4;ctx.stroke();
 function line(text,size,y,color="#fff"){
  ctx.fillStyle=color;ctx.font="bold "+size+"px system-ui";ctx.fillText(text,56,y,536);
 }
 line("DEEPSTEP    /    "+year,22,70,"#93deff");
 ctx.globalAlpha=Math.min(1,phase*6);
 line(current?new Date(m.month+"-01T00:00").toLocaleString("ru",{month:"long"}):"Итоги года",65,185);
 line(m.right+" из "+m.total+" верно",43,269);
 line(m.xp+" XP за тесты",32,337,"#ffdb9a");
 line(current?Object.keys(m.subjects).join(" · "):"Месяцев с тренировками · "+months.length,22,418);
 ctx.globalAlpha=1;ctx.fillStyle="#83efdc";ctx.fillRect(0,h-7,w*t/((months.length+1)*3),7);
}

export default function Film({months,year}){
 const ref=useRef(),[playing,set]=useState(false),[url,save]=useState(""),[error,warn]=useState("");
 useEffect(()=>{
  const el=ref.current;
  if(!playing){frame(el,months,year,2);return}
  let id,rec,stream,live=true;
  const pieces=[];
  try{
   if(el.captureStream&&window.MediaRecorder&&MediaRecorder.isTypeSupported("video/webm")){
    stream=el.captureStream(24);
    rec=new MediaRecorder(stream,{mimeType:"video/webm"});
    rec.ondataavailable=e=>{if(e.data.size)pieces.push(e.data)};
    rec.start();
   }else queueMicrotask(()=>warn("Здесь доступен только просмотр."));
  }catch{queueMicrotask(()=>warn("Браузер не поддерживает запись. Доступен просмотр."))}
  const start=performance.now();
  function play(time){
   const t=(time-start)/1000;
   frame(el,months,year,Math.max(0,Math.min(t,(months.length+1)*3-.01)));
   if(t<(months.length+1)*3)id=requestAnimationFrame(play);
   else{
    if(rec?.state==="recording"){rec.onstop=()=>{if(live){if(pieces.length)save(URL.createObjectURL(new Blob(pieces,{type:"video/webm"})));set(false)}};rec.stop()}
    else set(false);
   }
  }
  id=requestAnimationFrame(play);
  return ()=>{live=false;cancelAnimationFrame(id);if(rec?.state==="recording")rec.stop();stream?.getTracks().forEach(track=>track.stop())};
 },[months,year,playing]);
 useEffect(()=>()=>{if(url)URL.revokeObjectURL(url)},[url]);
 return <><canvas ref={ref} width="960" height="540"/><div className="w-row">
 <button onClick={()=>{save("");set(!playing)}}>{playing?"Остановить":"Смотреть фильм · "+(months.length+1)*3+" с"}</button>
 {url&&<a download={"DeepStep-"+year+".webm"} href={url}>Скачать WebM</a>}{error}</div></>;
}