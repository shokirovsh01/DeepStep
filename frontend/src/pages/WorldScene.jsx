import {useEffect,useRef,useState} from "react";
import {api} from "../api/client";

function render(canvas,city,energy,angle,ships,pos){
 const w=canvas.width,h=canvas.height,c=canvas.getContext("2d");
 const sky=c.createLinearGradient(0,0,0,h);
 sky.addColorStop(0,"#03081d");sky.addColorStop(.52,"#33296c");sky.addColorStop(1,"#090f29");
 c.fillStyle=sky;c.fillRect(0,0,w,h);
 for(let i=1;i<320;i++){
  c.fillStyle=i%6?"#a8cbff8a":"#fff";
  c.fillRect((i*i*37.91)%w,(i*137.35)%(h*.64),i%6?1:2,2);
 }
 const sun=c.createRadialGradient(w*.72,h*.24,0,w*.72,h*.24,h*.33);
 ["#fff8d9","#ffbc85","#fc7cb644","#be50db00"].forEach((v,i)=>sun.addColorStop([0,.25,.27,1][i],v));
 c.fillStyle=sun;c.fillRect(0,0,w,h);
 const s=Math.sin(angle),k=Math.cos(angle);
 function point(x,y,z){
  const d=z*k+x*s,scale=Math.min(w/910,h/560)*1300/(1300+d*.86-y*.5);
  return [w*.5+(x*k-z*s)*scale,h*.55-(y*.86+d*.5)*scale,d*.86-y*.5];
 }
 const faces=[];
 function face(points,color,line="#b0eeff33"){
  const vs=points.map(p=>point(...p));
  faces.push({vs,color,line,depth:vs.reduce((n,v)=>n+v[2],0)/vs.length});
 }
 function ring(x,z,y,r,n=6){
  return Array.from({length:n},(_,i)=>[x+r*Math.cos(i*2*Math.PI/n),y,z+r*Math.sin(i*2*Math.PI/n)]);
 }
 function draw(){
  faces.sort((a,b)=>b.depth-a.depth);
  for(const {vs,color,line} of faces){
   c.beginPath();for(const [x,y] of vs)c.lineTo(x,y);
   c.closePath();c.fillStyle=color;c.fill();c.strokeStyle=line;c.stroke();
  }
  faces.length=0;
 }
 for(let r=560;r>20;r-=40)face(ring(0,0,0,r,72),"#0b1533aa","#799df757");
 draw();
 function tower(x,z,r,height,tint){
  for(let y=0;y<height;y+=18){
   const a=ring(x,z,y,r),b=ring(x,z,y+17,r);
   for(let i=0;i<6;i++){
    const j=(i+1)%6;
    face([a[i],a[j],b[j],b[i]],["#22386a","#101a39","#292865"][i%3],tint+"60");
   }
  }
  face(ring(x,z,Math.ceil(height/18)*18,r),tint);
 }
 tower(0,0,53,60+Math.min(135,Math.sqrt(energy)*4),"#ffcd89");
 const labels=[];
 const list=Object.entries(city).sort((a,b)=>b[1]-a[1]);
 list.forEach(([name,score],i)=>{
  const t=i*2.39996,r=130+Math.sqrt(i/list.length)*235,x=r*Math.cos(t),z=r*Math.sin(t);
  const height=18+Math.min(135,Math.sqrt(score)*10);
  tower(x,z,28,height,["#73ebdd","#ae90ff","#68baff"][i%3]);
  if(i<3)labels.push([name,...point(x,height+40,z)]);
 });
 draw();
 c.font="bold "+Math.round(w<700?20:17)+"px system-ui";c.textAlign="center";
 for(const [name,x,y] of labels){
  c.lineWidth=5;c.strokeStyle="#08132a";c.strokeText(name,x,y,160);c.fillStyle="white";c.fillText(name,x,y,160);
 }
 c.lineWidth=1;
 function craft({x,z},color){
  const nose=[x,105,z+23],tail=[x,106,z-8];
  for(const side of [-1,1])face([nose,tail,[x+side*20,100,z-19]],color,"#ffffff");
  face([nose,[x,119,z-9],tail],"#eeeaff");
 }
 for(const ship of ships)craft(ship,"#ac9dff");
 if(pos)craft(pos,"#36f9c2");
 draw();
}

export default function Scene({data,onStation}){
 const canvas=useRef(),angle=useRef(.35),drag=useRef(null);
 const [pos,move]=useState(null),[online,set]=useState(null);
 const active=!!pos;
 const location=useRef(null);
 useEffect(()=>{
  location.current=pos;
  const el=canvas.current;
  const paint=()=>render(el,data.city,data.station.energy||0,angle.current,online?.fleet||data.fleet,pos);
  paint();
  let frame=0;
  function rotate(e){
   if(drag.current===null)return;
   angle.current+=(e.clientX-drag.current)*.01;drag.current=e.clientX;if(!frame)frame=requestAnimationFrame(()=>{frame=0;paint()});
  }
  el.addEventListener("pointermove",rotate);
  return ()=>{cancelAnimationFrame(frame);el.removeEventListener("pointermove",rotate)};
 },[data,online,pos]);
 useEffect(()=>{
  if(!active)return;
  let live=true,timer;
  async function tick(){
   try{
    const d=await api("/world/",{method:"POST",body:{action:"fly",...location.current}});
    if(live){set(d);onStation(d.station)}
   }catch{if(live)set({error:true,fleet:[]})}
   if(live)timer=setTimeout(tick,3500);
  }
  tick();
  return ()=>{live=false;clearTimeout(timer);api("/world/",{method:"POST",body:{action:"leave"}}).catch(()=>{})};
 },[active,onStation]);
 const clamp=n=>Math.min(290,Math.max(-290,n));
 return <div className="w-scene">
 <canvas ref={canvas} width="1050" height="620" aria-label="Город знаний и общая станция"
 onPointerDown={e=>{drag.current=e.clientX;e.currentTarget.setPointerCapture(e.pointerId)}} onLostPointerCapture={()=>drag.current=null}/>
 <div className="w-row"><button onClick={()=>{set(null);move(pos?null:{x:130,z:-200})}}>{pos?"Завершить полёт":"Войти в общий мир"}</button>
 {pos&&[[0,1,"↑"],[-1,0,"←"],[1,0,"→"],[0,-1,"↓"]].map(([x,z,label])=><button key={label} aria-label={"Полёт "+label} onClick={()=>move(p=>({...p,x:clamp(p.x+40*(x*Math.cos(angle.current)+z*Math.sin(angle.current))|0),z:clamp(p.z+40*(z*Math.cos(angle.current)-x*Math.sin(angle.current))|0)}))}>{label}</button>)}</div>
 <p>{online?.error?"Связь потеряна, переподключаемся…":pos?"Твой корабль бирюзовый. Рядом "+(online?.fleet||data.fleet).length+" других кораблей.":"Потяни сцену в сторону, чтобы повернуть город. В полёте другим видна позиция корабля без твоего имени."}</p>
 </div>;
}