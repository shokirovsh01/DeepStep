import {useEffect,useRef} from "react";

export default function Descent({world,day,finish}){
 const canvas=useRef(null);
 useEffect(()=>{
  const view=canvas.current,ctx=view.getContext("2d");
  if(!ctx){finish(false);return}
  const w=view.width,h=view.height,f=400;
  let frame,start;
  function render(now){
   start??=now;
   const t=Math.min(1,(now-start)/3200),alt=2+125*(1-t)**2;
   const horizon=112+55*t,travel=210*(1-(1-t)**2);
   const sky=ctx.createLinearGradient(0,0,0,horizon);
   sky.addColorStop(0,"#050c23");sky.addColorStop(1,day?world.color:world.deep);
   ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
   ctx.fillStyle="#fff6de";ctx.beginPath();ctx.arc(475,horizon-66,26,0,7);ctx.fill();
   ctx.fillStyle=world.deep;ctx.fillRect(0,horizon,w,h-horizon);
   function project(x,y,z){
    const k=f/(z-travel);
    return [w/2+x*k,horizon+(alt-y)*k];
   }
   function face(color,...points){
    ctx.fillStyle=color;ctx.beginPath();
    for(const p of points)ctx.lineTo(...p);
    ctx.closePath();ctx.fill();
   }
   for(let i=54;i>=1;i--){
    const z=i*12;
    if(z<=travel+1)break;
    const p=(x,y=0,d=0)=>project(x,y,z+d);
    for(const side of [-1,1]){
     const x=side*(20+(i*37)%70),height=(i*13)%29+3;
     face("#222841",p(x-17),p(x,height),p(x+17));
     face("#111632",p(x),p(x,height),p(x+17));
     const edge=side*6;
     face("#111932",p(0),p(edge),p(edge,0,12),p(0,0,12));
     face(world.color,p(edge),p(edge*.93),p(edge*.93,0,7),p(edge,0,7));
    }
    face("#fff8da",p(-.12),p(.12),p(.12,0,5),p(-.12,0,5));
   }
   ctx.strokeStyle="#b5fff5";ctx.lineWidth=2;
   ctx.strokeRect(338,154,44,32);
   for(const x of [285,390])ctx.strokeRect(x,170,45,1);
   face("#081021",[0,350],[0,230],[180,293],[540,293],[720,230],[720,350]);
   for(const side of [0,720]){
    const d=side?-1:1;
    face("#0d1427",[side,0],[side+119*d,0],[side+16*d,250],[side,250]);
   }
   ctx.font="bold 19px monospace";ctx.fillStyle="#adfff5";ctx.textAlign="center";
   ctx.fillText("↓ "+Math.round(alt-2)+" м   ·   "+Math.round(131*(1-t))+" м/с",360,326);
   if(t<1)frame=requestAnimationFrame(render);else finish(false);
  }
  frame=requestAnimationFrame(render);
  return ()=>cancelAnimationFrame(frame);
 },[day,world,finish]);
 return <div style={{clear:"both",textAlign:"center"}}>
 <canvas ref={canvas} width="720" height="350" style={{width:"100%",borderRadius:16}} aria-label="Вид из кабины во время посадки"/>
 <p>Спуск · {world.name}</p><button onClick={()=>finish(false)}>Пропустить посадку</button>
 </div>;
}
