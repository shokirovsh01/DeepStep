import {useEffect,useRef,useState} from "react";
import {reducedMotionQuery} from "../motion";

const tau=2*Math.PI;
function texture(id,color){
 const c=document.createElement("canvas");
 c.width=1024;c.height=512;
 const g=c.getContext("2d");
 g.fillStyle=color;g.fillRect(0,0,1024,512);
 let seed=917+id;
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 function oval(x,y,w,h,tint){
  g.fillStyle=tint;g.beginPath();g.ellipse(x,y,w,h,0,0,tau);g.fill();
 }
 if(id===3){
  const lands=[
   [[-168,66],[-140,70],[-110,73],[-62,60],[-80,50],[-57,48],[-80,30],[-97,21],[-79,8],[-104,19],[-124,41],[-130,56]],
   [[-81,9],[-58,10],[-35,-7],[-49,-26],[-68,-55],[-76,-27],[-81,-4]],
   [[-54,60],[-73,78],[-19,83],[-31,68]],
   [[-17,15],[-5,36],[17,32],[32,31],[44,12],[51,11],[34,-16],[21,-35],[12,-34],[9,3]],
   [[-9,36],[-1,49],[11,55],[20,71],[42,65],[85,77],[175,66],[135,44],[106,19],[101,4],[82,24],[77,8],[62,25],[42,14],[34,34],[17,41]],
   [[113,-21],[131,-11],[140,-16],[145,-10],[154,-28],[140,-39],[131,-32],[116,-35]],
   [[-180,-70],[-45,-76],[10,-67],[99,-70],[179,-68],[180,-90],[-180,-90]]
  ];
  for(const path of lands){
   g.beginPath();
   for(const [i,[x,y]] of path.entries()){
    const [u,v]=path[(i+1)%path.length];
    for(let k=0;k<32;k++)g.lineTo((180+x+(u-x)*k/32+rand()*2)*1024/360,(90-y-(v-y)*k/32+rand()*2)*512/180);
   }
   const grad=g.createLinearGradient(0,0,0,512);
   ["#eefcff","#67845b","#b8a468","#3b8249","#918551","#fff"].forEach((v,i)=>grad.addColorStop(i/5,v));
   g.fillStyle=grad;g.fill();
  }
 }
 const bands=[2,5,6,7,8].includes(id);
 if(bands){
  for(let y=0;y<512;y+=2){
   g.fillStyle="rgba("+(Math.sin(y*.12)+Math.cos(y*.046)>0?"255,248,218":"46,26,62")+","+(rand()*(id===5?.42:.18))+")";
   g.beginPath();
   for(let x=0;x<=1024;x+=4)g.lineTo(x,y+Math.sin(x*tau/256+y*.04)*3+Math.sin(x*tau/64)*.8);
   g.lineTo(1024,y+6);g.lineTo(0,y+6);g.fill();
  }
 }
 for(let j=0;j<9500;j++){
  const x=rand()*1024,y=rand()*512;
  oval(x,y,bands?rand()*60:rand()*13,rand()*3,rand()>.48?"#ffffff12":"#160c2812");
  if((id===1||id===9)&&j<850){
   const r=rand()**4*19+1;
   oval(x,y,r,r,"#fafafa50");oval(x,y-1,r*.94,r*.94,"#18172955");
  }
  if(id===3&&j<1000)oval(x,y+Math.sin(x/55)*9,rand()*23,rand()*5,"#ffffff59");
 }
 if(id===5||id===8){
  for(let k=50;k>0;k-=3)oval(560,315,k,k*.5,k%2?"#fff3":id===5?"#ac4527bb":"#113376aa");
 }
 if(id===4){oval(512,6,512,17,"#eee9");oval(512,509,512,20,"#eee9")}
 return g.getImageData(0,0,1024,512).data;
}

// Orthographic rays through a unit sphere. Cache latitude, longitude and light per pixel.
function sphere(n,tilt,sun){
 const list=[],cos=Math.cos(tilt),sin=Math.sin(tilt);
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const x=(2*i+1)/n-1,y=(2*j+1)/n-1,r=x*x+y*y;
  if(r>1)continue;
  const z=Math.sqrt(1-r);
  list.push((j*n+i)*4,Math.floor((Math.atan2(x,z*cos-y*sin)/tau+.5)*1024),
   Math.min(511,Math.floor((Math.asin(Math.min(1,y*cos+z*sin))/Math.PI+.5)*512))*1024,
   sun?1.16-.32*r:.085+1.06*Math.pow(Math.max(0,-.68*x-.42*y+.6*z),.64),Math.pow(1-z,4)*92);
 }
 return new Float32Array(list);
}

export default function Globe56({id,color,label}){
 const ref=useRef(null),control=useRef({yaw:0,pitch:0});
 const [play,setPlay]=useState(()=>!reducedMotionQuery().matches),[zoom,setZoom]=useState(1);
 useEffect(()=>{
  const canvas=ref.current,g=canvas.getContext("2d"),small=innerWidth<600||navigator.deviceMemory<=4;
  const n=small?224:360,tex=texture(id,color),off=document.createElement("canvas");
  off.width=off.height=n;
  const ctx=off.getContext("2d"),frame=ctx.createImageData(n,n),pixels=frame.data;
  const state=control.current;
  if(state.id!==id){state.id=id;state.yaw=0;state.pitch=0}
  let map=sphere(n,state.pitch,id===0),last=0,raf,drag=null,dirty=true,angle=state.pitch;
  function ring(front){
   if(id!==6&&id!==7)return;
   for(let j=0;j<65;j++){
    if(j>42&&j<47)continue;
    const radius=1.19+j*.011;
    g.strokeStyle=(id===6?"#ffdd9e":"#a3fffa")+(j%4===0?"99":"50");
    g.lineWidth=.009;
    g.beginPath();g.ellipse(0,0,radius,radius*.24,0,front?0:Math.PI,front?Math.PI:tau);g.stroke();
   }
  }
  function draw(t){
   if(dirty&&angle!==state.pitch){angle=state.pitch;map=sphere(n,angle,id===0)}
   const shift=Math.floor(state.yaw*1024);
   for(let k=0;k<map.length;k+=5){
    const p=map[k],s=(map[k+2]+((map[k+1]+shift)&1023))*4,l=map[k+3],rim=map[k+4];
    pixels[p]=tex[s]*l+rim*.6;pixels[p+1]=tex[s+1]*l+rim*.8;pixels[p+2]=tex[s+2]*l+rim;pixels[p+3]=255;
   }
   ctx.putImageData(frame,0,0);
   g.clearRect(0,0,800,600);g.save();g.translate(400,300);
   const radius=id===6?197:id===7?151:243;
   g.scale(radius,radius);g.rotate(id===7?1.32:-.22);
   const halo=g.createRadialGradient(0,0,.96,0,0,1.21);
   halo.addColorStop(0,color+"ac");halo.addColorStop(1,color+"00");
   g.fillStyle=halo;g.fillRect(-1.25,-1.25,2.5,2.5);
   ring(false);g.drawImage(off,-1,-1,2,2);ring(true);g.restore();
   last=t;dirty=false;
  }
  function loop(t){
   if(!document.hidden&&(dirty||play&&t-last>=(small?48:32))){
    if(play&&!drag)state.yaw+=Math.min(80,t-last)/38000*(id===2||id===7?-1:1);
    draw(t);
   }
   if(play||dirty)raf=requestAnimationFrame(loop);
  }
  function invalidate(){dirty=true;cancelAnimationFrame(raf);raf=requestAnimationFrame(loop)}
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY]};
  canvas.onpointermove=e=>{
   if(!drag)return;
   state.yaw-=(e.clientX-drag[0])/canvas.clientWidth;
   state.pitch=Math.max(-1.4,Math.min(1.4,state.pitch+(e.clientY-drag[1])*.008));
   drag=[e.clientX,e.clientY];invalidate();
  };
  canvas.onlostpointercapture=()=>{drag=null};
  canvas.onkeydown=e=>{
   if(!["ArrowRight","ArrowLeft"].includes(e.key))return;
   e.preventDefault();state.yaw+=e.key==="ArrowLeft"?-.05:.05;invalidate();
  };
  draw(performance.now());if(play)raf=requestAnimationFrame(loop);
  return ()=>{cancelAnimationFrame(raf);canvas.onkeydown=canvas.onpointerdown=canvas.onpointermove=canvas.onlostpointercapture=null};
 },[id,color,play]);
 return <div className="model56">
 <div className="window56"><canvas width="800" height="600" ref={ref} tabIndex={0} aria-label={label+" · вращение стрелками или перетаскиванием"} style={{transform:"scale("+zoom+")"}}/></div>
 <nav><button onClick={()=>setPlay(!play)}>{play?"Ⅱ Пауза":"▷ Вращать"}</button>
 <label>Масштаб <input type="range" min=".7" max="1.7" step=".05" value={zoom} onChange={e=>setZoom(+e.target.value)}/></label></nav>
 </div>
}
