// The disc and its lensed far side are drawn once. Scroll only moves the resulting layer.
export function paintHorizon(canvas, lite) {
  const size = lite ? 512 : 1024;
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.scale(size / 1024, size / 1024);
  ctx.translate(512, 512);
  let seed = 812;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  function halo(radius, stops, flatten = 1) {
    ctx.save();
    ctx.scale(1, flatten);
    const g = ctx.createRadialGradient(0,0,0,0,0,radius);
    for (const [position, color] of stops) g.addColorStop(position,color);
    ctx.fillStyle = g;
    ctx.fillRect(-radius,-radius,2*radius,2*radius);
    ctx.restore();
  }
  halo(505, [[0,"#160e21"],[.25,"#260f1b"],[.42,"#fa643435"],[.72,"#ff8f4510"],[1,"#ff7c4000"]]);
  ctx.globalCompositeOperation = "lighter";
  halo(508, [[0,"#ffb35688"],[.5,"#ff77384a"],[1,"#ff863000"]], .22);
  const gradient = ctx.createLinearGradient(-462,0,462,0);
  [[0,"#91331500"],[.21,"#c74520"],[.48,"#ff8042"],[.68,"#ffd292"],[1,"#fe5d1400"]]
    .forEach(([at, color]) => gradient.addColorStop(at,color));
  ctx.strokeStyle = gradient;
  const rings = lite ? 160 : 340;
  for (let i=0;i<rings;i++) {
    const t=random(), radius=153+335*t*t;
    ctx.globalAlpha=(.022+.18*random())*(1-t*.7);
    ctx.lineWidth=.6+random()*2.6;
    // A bent arc above the shadow and a narrower secondary image below.
    const arch=118+81*t+random()*4;
    ctx.beginPath();
    ctx.moveTo(-radius,0);
    ctx.bezierCurveTo(-radius*.55,-t*30,-arch*.92,-arch,0,-arch);
    ctx.bezierCurveTo(arch*.92,-arch,radius*.55,-t*30,radius,0);
    ctx.stroke();
    ctx.globalAlpha*=.45;
    ctx.beginPath();
    ctx.ellipse(0,0,arch,105+t*50,0,0,Math.PI);
    ctx.stroke();
  }
  ctx.globalAlpha=1;
  ctx.globalCompositeOperation="source-over";
  halo(158, [[0,"#01010a"],[.66,"#010109"],[.675,"#fff8d7"],[.69,"#ffaf64"],[.74,"#ed673991"],[1,"#ff9b5000"]]);
  ctx.globalCompositeOperation="lighter";
  for(let i=0;i<rings;i++){
    const r=160+random()*320;
    const angle=random()*Math.PI;
    ctx.globalAlpha=(.08+random()*.48)*(1-r/580);
    ctx.lineWidth=.5+random()*2;
    ctx.beginPath();
    ctx.ellipse(0,-9,r,r*.137,0,angle,Math.min(Math.PI,angle+.2+random()*1.8));
    ctx.stroke();
  }
  ctx.globalAlpha=1;
  halo(505,[[0,"#ffcb95aa"],[.65,"#ffad5470"],[1,"#ff773300"]],.025);
}

const smooth = n => {
  const t=Math.max(0,Math.min(1,n));
  return t*t*(3-2*t);
};

// Fixed world coordinates keep the return flight identical when scrolling backwards.
const stars=Array.from({length:320},(_,i)=>{
  const angle=i*2.399963;
  const r=.21+.78*((i*71)%317)/317;
  return [Math.cos(angle)*r,Math.sin(angle)*r,((i*139)%331)/331];
});

function tunnel(canvas,t,color,width,height,lite){
  const ctx=canvas.getContext("2d");
  if(!ctx||!width||!height)return;
  const scale=Math.min(1,(lite?640:1250)/Math.max(width,height));
  const w=Math.round(width*scale),h=Math.round(height*scale);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  const size=Math.min(w,h);
  ctx.setTransform(1,0,0,1,0,0);
  ctx.clearRect(0,0,w,h);
  ctx.translate(w*.5+size*.056*smooth(t),h*.5);
  const aperture=.018+.55*t*t*t;
  const glow=ctx.createRadialGradient(0,0,0,0,0,size*1.4);
  glow.addColorStop(0,"#020311");
  glow.addColorStop(aperture*.65,color);
  glow.addColorStop(aperture*.71,color+"55");
  glow.addColorStop(aperture*.86,"#090823");
  glow.addColorStop(.52,color+"29");
  glow.addColorStop(1,"#01020b");
  ctx.fillStyle=glow;
  ctx.fillRect(-w,-h,w*2,h*2);
  ctx.globalCompositeOperation="lighter";
  ctx.rotate(t*.53);
  ctx.strokeStyle=color;
  const count=lite?100:stars.length;
  ctx.fillStyle=color;
  for(let i=0;i<(lite?200:1100);i++){
    const a=i*2.4+t+Math.sin(i*17.23)*.49;
    const depth=(i*.61803399+1-t*.69)%1;
    const radius=size*.105/(depth+.025);
    const sparkle=(i%5)*.22+.5;
    ctx.globalAlpha=.65*Math.sin(depth*Math.PI);
    ctx.fillRect(Math.cos(a)*radius,Math.sin(a)*radius,sparkle,sparkle);
  }
  for(let i=0;i<count;i++){
    const [x,y,z]=stars[i];
    const depth=(z+1-t*.97)%1;
    const near=size*.16/(depth+.035);
    const far=size*.16/(depth+.037+.035*Math.sin(t*Math.PI)*(i%9)/8);
    if(near*Math.hypot(x,y)<size*aperture)continue;
    ctx.globalAlpha=(1-depth)*.86;
    ctx.lineWidth=.4+1.1*(1-depth);
    ctx.beginPath();
    ctx.moveTo(x*far,y*far);
    ctx.lineTo(x*near,y*near);
    ctx.stroke();
  }
  for(let i=0;i<12;i++){
    const z=(i/12+1-t*.82)%1;
    const radius=size*.126/(z+.025);
    if(radius<size*aperture)continue;
    ctx.globalAlpha=.23*Math.sin(z*Math.PI);
    ctx.lineWidth=.65+(1-z)*1.5;
    ctx.beginPath();
    const a=i*2.4+t+Math.sin(i*17.23)*.49;
    ctx.arc(0,0,radius,a,a+Math.PI*1.55);
    ctx.stroke();
  }
  if(t>.32){
    ctx.globalAlpha=1;
    ctx.globalCompositeOperation="destination-out";
    const radius=size*aperture*.93;
    const opening=ctx.createRadialGradient(0,0,0,0,0,radius);
    opening.addColorStop(0,"#fff");
    opening.addColorStop(.76,"#fff");
    opening.addColorStop(1,"#fff0");
    ctx.fillStyle=opening;
    ctx.globalAlpha=smooth((t-.32)/.33);
    ctx.fillRect(-radius,-radius,2*radius,2*radius);
  }
  ctx.globalAlpha=1;
  ctx.globalCompositeOperation="source-over";
}

export function moveHorizon(layer,position,stops,width,height,lite,mode,tone){
  const crossing=Math.round(position);
  const offset=position-crossing;
  if(!crossing||!stops[crossing]||offset<=-.15||offset>=.19){
    if(!layer.hidden)layer.hidden=true;
    return;
  }
  const disc=layer.firstElementChild,warp=layer.lastElementChild;
  const approach=smooth((offset+.15)/.18);
  const blend=smooth((offset+.048)/.064);
  const exit=smooth((offset-.072)/.118);
  layer.hidden=false;
  layer.style.opacity=smooth((offset+.15)/.068)*(1-exit);
  disc.style.opacity=1-blend;
  disc.style.transform="rotate("+(-24+approach*27)+"deg) scale("+(.26*Math.pow(13,approach))+")";
  layer.style.backgroundColor="rgba(1,1,10,"+(1-smooth(offset/.075))+")";
  warp.style.opacity=mode==="disc"?0:blend;
  if(mode==="disc")return;
  if(blend)tunnel(warp,smooth((offset+.048)/.238),tone||stops[crossing].color,width,height,lite);
}
