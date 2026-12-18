import {useEffect,useRef} from "react";
const rad=Math.PI/180;
const rgba=["#a4caff","#dae7ff","#fff7dc","#ffd5aa","#ffa875"];

function point({alt,az}){
 const r=1-alt/90;
 return [-Math.sin(az*rad)*r,-Math.cos(az*rad)*r];
}

export default function Dome({sky,target,group,zoom,lines,labels,select}){
 const ref=useRef(null),hits=useRef([]);
 useEffect(()=>{
  const el=ref.current;
  function paint(){
   const size=Math.max(260,el.clientWidth),ratio=Math.min(2,devicePixelRatio||1);
   el.width=el.height=Math.round(size*ratio);
   const g=el.getContext("2d");
   g.scale(ratio,ratio);
   const c=size/2,r=c-22;
   const [tx,ty]=target?.alt>=0&&zoom>1?point(target):[0,0];
   const xy=p=>{const [x,y]=point(p);return [c+r*zoom*(x-tx),c+r*zoom*(y-ty)]};
   const inside=([x,y])=>Math.hypot(x-c,y-c)<r;
   const circle=(x,y,d)=>{g.beginPath();g.arc(x,y,d,0,Math.PI*2)};
   g.textAlign="center";g.textBaseline="middle";
   g.font="bold 12px system-ui";g.fillStyle="#c6e6ff";
   if(zoom===1)for(const [label,x,y] of [["С",c,10],["В",10,c],["Ю",c,size-10],["З",size-10,c]])g.fillText(label,x,y);
   circle(c,c,r);g.lineWidth=1.4;g.strokeStyle="#6684bc";g.stroke();
   g.save();g.clip();
   const bg=g.createRadialGradient(c,c,0,c,c,r);
   bg.addColorStop(0,"#131633");bg.addColorStop(.8,"#070d21");bg.addColorStop(1,"#102747");g.fillStyle=bg;g.fillRect(0,0,size,size);
   circle(c-tx*r*zoom,c-ty*r*zoom,r*zoom);g.clip();
   g.strokeStyle="#97cfff24";g.lineWidth=1;
   if(zoom===1){
    for(const f of [1/3,2/3]){circle(c,c,r*f);g.stroke()}
    for(let i=0;i<12;i++){g.beginPath();g.moveTo(c,c);g.lineTo(c+r*Math.cos(i*Math.PI/6),c+r*Math.sin(i*Math.PI/6));g.stroke()}
   }
   const names=[];
   for(const [id,paths] of Object.entries(sky.paths)){
    if(!lines&&id!==group)continue;
    const focus=id===group;
    g.strokeStyle=focus?"#ffd384":"#70b5f95c";g.lineWidth=focus?2:1;
    for(const path of paths){
     g.beginPath();let start=true;
     for(const p of path){
      if(p.alt<0){start=true;continue}
      const [x,y]=xy(p);if(start)g.moveTo(x,y);else g.lineTo(x,y);start=false;
     }
     g.stroke();
    }
    if(focus&&sky.centers[id])names.push([sky.centers[id],"#ffe0a4"]);
   }
   const points=[];
   for(const p of sky.objects){
    if(p.alt<0)continue;
    const [x,y]=xy(p);
    if(!inside([x,y]))continue;
    const planet=p.mag===undefined;
    const d=planet?(p.id==="Sun"||p.id==="Moon"?5:3.4):Math.max(.55,2.18-p.mag*.31)*Math.pow(zoom,.28);
    const color=planet?(p.id==="Moon"?"#fff5cf":"#ffbb72"):rgba[Math.min(4,Math.max(0,Math.floor(p.bv*2+1)))];
    g.fillStyle=color;
    if(d>=2){g.globalAlpha=.18;circle(x,y,d*2);g.fill();g.globalAlpha=1}
    circle(x,y,d);g.fill();points.push({x,y,p});
    if(labels&&(planet||p.mag<(zoom>1?2.5:.9))&&p.name)names.push([p,color]);
   }
   hits.current=points;
   if(target?.alt>=0){
    const [x,y]=xy(target);circle(x,y,10);g.strokeStyle="#80fff0";g.lineWidth=1.5;g.stroke();
    names.unshift([target,"#acfff4"]);
   }
   const used=[];
   g.font="600 11px system-ui";
   for(const [p,color] of names){
    const [x,y]=xy(p),name=p.name||"HIP "+p.id,w=g.measureText(name).width/2+5;
    if(!inside([x+w,y+17])||!inside([x-w,y+17])||used.some(([a,b,l])=>Math.abs(x-a)<w+l&&Math.abs(y-b)<15))continue;
    g.lineWidth=3;g.strokeStyle="#061127";g.strokeText(name,x,y+17);g.fillStyle=color;g.fillText(name,x,y+17);
    used.push([x,y,w]);
   }
   g.restore();
  }
  paint();
  const observer=new ResizeObserver(paint);observer.observe(el);
  return ()=>observer.disconnect();
 },[sky,target,group,zoom,lines,labels]);
 return <canvas className="dome57" ref={ref} aria-label="Карта неба. Выбери объект на карте или в списке" onClick={e=>{
  const b=e.currentTarget.getBoundingClientRect();
  let best=18,hit=null;
  for(const {x,y,p} of hits.current){
   const dist=Math.hypot(x+b.left-e.clientX,y+b.top-e.clientY)+(p.mag??-1)*.75;
   if(dist<best){best=dist;hit=p}
  }
  if(hit)select(hit.id);
 }}/>;
}
