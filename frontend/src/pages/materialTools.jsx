import {download} from "./materialExport";
import {useEffect,useRef,useState} from "react";

export function Ink({save,disabled=false}){
  const ref=useRef(null);
  const drawing=useRef(null);
  const [used,mark]=useState(false);
  function clear(){
    const ctx=ref.current.getContext("2d");
    ctx.fillStyle="#fff";ctx.fillRect(0,0,960,380);
    drawing.current=null;mark(false);
  }
  useEffect(()=>{
    const ctx=ref.current.getContext("2d");
    ctx.fillStyle="#fff";ctx.fillRect(0,0,960,380);
  },[]);
  function point(e){
    const rect=e.currentTarget.getBoundingClientRect();
    return [(e.clientX-rect.left)*960/rect.width,(e.clientY-rect.top)*380/rect.height];
  }
  function start(e){
    if(disabled||drawing.current)return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current={id:e.pointerId,from:point(e)};
    move(e);
  }
  function move(e){
    const pen=drawing.current;
    if(!pen||pen.id!==e.pointerId)return;
    const ctx=ref.current.getContext("2d");
    const to=point(e);
    ctx.strokeStyle="#142344";ctx.lineWidth=5;ctx.lineCap="round";
    ctx.beginPath();ctx.moveTo(...pen.from);ctx.lineTo(...to);ctx.stroke();
    pen.from=to;mark(true);
  }
  return <div className="space-y-2">
    <canvas width="960" height="380" ref={ref} aria-label="Поле для рукописной записи" className="block w-full rounded-xl bg-white touch-none cursor-crosshair"
      onPointerDown={start} onPointerMove={move} onLostPointerCapture={e=>{if(e.pointerId===drawing.current?.id)drawing.current=null}}/>
    <div className="flex flex-wrap gap-2">
      <button disabled={disabled} onClick={clear}>Очистить</button>
      <button disabled={!used||disabled} onClick={()=>ref.current.toBlob(blob=>blob&&download(blob,"deepstep.png"))}>Скачать PNG</button>
      {save&&<button disabled={!used||disabled} onClick={()=>ref.current.toBlob(blob=>blob&&save(new File([blob],"formula.png",{type:"image/png"})))}>Разобрать с ИИ</button>}
    </div>
  </div>;
}

export function MapView({title,lines}){
  const ref=useRef(null);
  const rows=lines.map(line=>{
    const [head,...tail]=line.split(":");
    return [head,...tail.join(":").split(/[,;]/).map(s=>s.trim()).filter(Boolean)];
  });
  return <div>
    <div ref={ref} className="study-map">
      <strong>{title}</strong>
      <ul>{rows.map(([head,...items],i)=><li key={i}><b>{head}</b>
        {!!items.length&&<ul>{items.map((item,j)=><li key={j}>{item}</li>)}</ul>}</li>)}</ul>
    </div>
    <button onClick={()=>{
      const css="body{background:#10142e;color:white;font:18px/1.6 system-ui;padding:5%;overflow-wrap:anywhere}strong,b{color:#98ffe0}ul{list-style:none;border-left:2px solid #977ed5;padding-left:20px}li{margin:12px 0}li:before{content:'─ ';color:#977ed5}";
      download(new Blob(['<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'</style>'+ref.current.innerHTML],{type:"text/html"}),"deepstep-map.html");
    }}>Скачать карту</button>
  </div>;
}

function frame(ctx,title,slide,i,total,fraction){
  const bg=ctx.createLinearGradient(0,0,1280,720);
  bg.addColorStop(0,"#08182f");bg.addColorStop(1,"#402467");
  ctx.fillStyle=bg;ctx.fillRect(0,0,1280,720);
  ctx.strokeStyle="#b6cdf534";
  for(let k=0;k<5;k++){
    ctx.beginPath();ctx.ellipse(1150,70,220+50*k,70+30*k,-.45,0,Math.PI*2);ctx.stroke();
  }
  ctx.fillStyle="#a3f5dc";ctx.font="bold 28px sans-serif";
  ctx.fillText("DeepStep    /    "+title,72,88,975);
  ctx.fillText((i+1)+" / "+total,1100,88);
  ctx.fillStyle="white";ctx.font="bold 48px sans-serif";
  const parts=[];let row="";
  for(const word of slide.split(/\s+/)){
    if(row && ctx.measureText(row+" "+word).width>1110){parts.push(row);row=""}
    row+=(row?" ":"")+word;
  }
  parts.push(row);
  parts.forEach((line,n)=>ctx.fillText(line,72,360+(n-(parts.length-1)/2)*62,1110));
  ctx.fillStyle="#98ffdf";ctx.fillRect(0,708,1280*(i+fraction)/total,12);
}

export function Video({title,slides}){
  const canvas=useRef(null);
  const session=useRef(null);
  const [status,set]=useState("");
  const [url,show]=useState("");
  useEffect(()=>()=>{session.current?.cancel()},[]);
  useEffect(()=>()=>{if(url)URL.revokeObjectURL(url)},[url]);
  function record(){
    show("");
    const c=canvas.current,ctx=c.getContext("2d");
    let stream,rec,timer,dead=false;
    const chunks=[];
    function cancel(){
      dead=true;clearInterval(timer);
      if(rec?.state==="recording")rec.stop();
      stream?.getTracks().forEach(t=>t.stop());
      session.current=null;
    }
    function fail(){cancel();set("Не удалось записать видео. Скачай презентацию или попробуй другой браузер.")}
    try{
      stream=c.captureStream(12);
      rec=new MediaRecorder(stream,{videoBitsPerSecond:1800000});
      session.current={cancel};
      rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
      rec.onstop=()=>{
        if(dead)return;
        if(!chunks.length)return fail();
        cancel();show(URL.createObjectURL(new Blob(chunks,{type:rec.mimeType})));set(rec.mimeType.includes("mp4")?"mp4":"webm");
      };
      rec.onerror=fail;
      let tick=0;
      function draw(){
        const i=Math.floor(tick/48);
        if(i>=slides.length){clearInterval(timer);rec.stop();return}
        frame(ctx,title,slides[i],i,slides.length,(tick%48)/48);
        set("Запись · "+(i+1)+" / "+slides.length);tick++;
      }
      rec.start();draw();timer=setInterval(draw,1000/12);
    }catch{fail()}
  }
  const busy=status.startsWith("Запись");
  return <div className="space-y-3">
    <p>Видео без звука · 4 секунды на экран · оставь вкладку открытой до конца записи.</p>
    <canvas width="1280" height="720" className="w-full rounded-xl" hidden={!busy} ref={canvas}/>
    {busy?<button onClick={()=>{session.current?.cancel();set("")}}>Остановить и отменить</button>:<button onClick={record}>Создать видео</button>}
    {url?<><video className="w-full rounded-xl" src={url} controls playsInline/><a download={"deepstep."+status} href={url}>Скачать видео</a></>:<span role="status">{status}</span>}
  </div>;
}
