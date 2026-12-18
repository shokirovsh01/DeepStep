import {settlementCamera} from "./settlement";

const wrap=n=>n-Math.floor(n);
const tau=Math.PI*2;

function paint(ctx,scene,t,lite){
  const {world,p,simple}=scene;
  const {width:w,height:h}=ctx.canvas;
  const {project,eyeX,accent,focal,z}=settlementCamera(world,p,w,h,simple);
  ctx.clearRect(0,0,w,h);
  const phase=t+world*13;
  ctx.fillStyle=ctx.strokeStyle=accent;
  // Each sky has its own drifting particles or signal pattern.
  for(let i=0;i<(lite?14:40);i++){
    const a=phase*.43+i*1.63;
    const x=wrap(i*.618+Math.sin(a)*.03)*w;
    const y=wrap(i*.373-phase*(.02+i%5*.003))*h*.55;
    ctx.globalAlpha=(.45+.32*Math.sin(a))*Math.sin(Math.PI*y/(h*.55));
    const r=1+i%3;
    if(world===0){
      ctx.beginPath();ctx.arc(x,y,r*.7,0,tau);ctx.fill();
    }else if(world===1){
      ctx.font=(11+i%8)+"px serif";
      ctx.fillText("Ω語БλあЖ"[i%6],x,y);
    }else if(world===2){
      ctx.fillRect(x,y,r*4,1.5);ctx.fillRect(x,y+4,r*2,1);
    }else if(world===3){
      ctx.fillRect(x,y,2,r*4);ctx.fillRect(x+3,y+5,2,2);
    }else if(world===4){
      ctx.fillRect(x,y,r,r);ctx.fillRect(x-r,y+r,r,r);
    }else if(i%5===0){
      ctx.beginPath();ctx.arc(x,y,3+wrap(t*.45+i*.13)*24,Math.PI*1.25,Math.PI*1.75);ctx.stroke();
    }
  }
  ctx.globalAlpha=1;
  // Elevated transit line behind the foreground buildings.
  const depth=16+(world%3)*2;
  const [,rail]=project(eyeX,1.1,depth);
  const unit=focal/depth;
  ctx.fillStyle="#141831";ctx.fillRect(0,rail,w,unit*.11);
  ctx.fillStyle=accent;ctx.fillRect(0,rail,w,1);
  for(let i=-24;i<=24;i+=4){
    const [x]=project(i,1.1,depth);
    ctx.fillStyle="#20203b";ctx.fillRect(x,rail,unit*.13,unit*1.2);
  }
  const train=wrap(phase*.058)*(w+unit*6)-unit-eyeX*unit*.25;
  for(let i=0;i<3;i++){
    const x=train-i*unit*1.45;
    ctx.fillStyle="#1c203b";
    ctx.fillRect(x,rail-unit*.4,unit*1.4,unit*.37);
    ctx.fillStyle=accent;
    for(let j=0;j<5;j++)ctx.fillRect(x+unit*(.07+j*.26),rail-unit*.33,unit*.2,unit*.16);
  }
  for(let i=0;i<(lite?1:3);i++){
    const u=wrap(t/(11+i*4)+i*.31+world*.17+.32);
    const sign=i===1?-1:1;
    const d=13+6*i+3*Math.cos(u*tau);
    const x=sign*(u-.5)*(w*21/focal+16);
    const [sx,sy]=project(x,5.7+i*.76+.46*Math.sin(u*tau+z*.1),d);
    const scale=focal/d;
    ctx.save();
    const altitude=w<h?Math.max(h*.105,sy*.72+h*.075):sy;
    ctx.translate(sx,altitude);ctx.scale(sign*scale,scale);
    ctx.rotate(.09*Math.cos(u*tau));
    const tail=ctx.createLinearGradient(-2.4,0,0,0);
    tail.addColorStop(0,accent+"00");tail.addColorStop(1,accent);
    ctx.fillStyle=tail;
    ctx.beginPath();ctx.moveTo(-2.4,.02);ctx.lineTo(0,-.08);ctx.lineTo(0,.11);ctx.fill();
    ctx.fillStyle="#151b36";ctx.strokeStyle=accent;ctx.lineWidth=.025;
    ctx.beginPath();ctx.moveTo(-.18,-.27);ctx.lineTo(.36,-.12);
    ctx.lineTo(.91,.05);ctx.lineTo(.22,.14);ctx.lineTo(-.13,.08);
    ctx.lineTo(.04,-.04);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.fillStyle="#fff7d9";ctx.fillRect(.35,-.075,.2,.06);
    ctx.restore();
  }
}

export function createTraffic(canvas,lite){
  const ctx=canvas.getContext("2d");
  let scene,frame,last=-Infinity;
  function tick(now){
    frame=0;
    if(!scene||document.hidden)return;
    if(now-last>=(lite?50:32)){
      paint(ctx,scene,now/1000,lite);
      last=now;
    }
    frame=requestAnimationFrame(tick);
  }
  function visibility(){
    if(frame)cancelAnimationFrame(frame);
    frame=0;
    if(scene&&!document.hidden)frame=requestAnimationFrame(tick);
  }
  document.addEventListener("visibilitychange",visibility);
  return {
    update(world,p,width,height,simple,opacity){
      if(!ctx)return;
      canvas.style.opacity=opacity;
      if(!opacity){scene=null;visibility();return}
      const scale=Math.min(1,(lite?680:1350)/Math.max(width,height));
      const w=Math.round(width*scale),h=Math.round(height*scale);
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
      if(!scene||scene.world!==world)last=-Infinity;
      scene={world,p,simple};
      if(!frame)visibility();
    },
    destroy(){
      document.removeEventListener("visibilitychange",visibility);
      cancelAnimationFrame(frame);
    }
  };
}
