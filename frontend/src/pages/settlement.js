// Project masonry from world coordinates, matching the active terrain camera.
export function drawSettlement(canvas,world,p,width,height,simple){
  const ctx=canvas.getContext("2d");
  if(!ctx)return [];
  const ratio=Math.min(1,900/height);
  const w=Math.round(width*ratio),h=Math.round(height*ratio);
  if(canvas.width!==w || canvas.height!==h){canvas.width=w;canvas.height=h;}
  ctx.clearRect(0,0,w,h);
  const {project,eyeX,z,accent,focal}=settlementCamera(world,p,w,h,simple);
  function face(a,b,c,d,color){
    ctx.fillStyle=color;
    ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.lineTo(...c);ctx.lineTo(...d);ctx.fill();
  }
  function block(x,d,y,sx,sy,sz){
    const a=project(x,y,d),b=project(x+sx,y,d),c=project(x+sx,y+sy,d),e=project(x,y+sy,d);
    const side=x>eyeX?x:x+sx;
    face(project(side,y,d),project(side,y,d+sz),project(side,y+sy,d+sz),project(side,y+sy,d),x>eyeX?"#514452":"#302e41");
    face(e,c,project(x+sx,y+sy,d+sz),project(x,y+sy,d+sz),accent);
    const front=ctx.createLinearGradient(e[0],e[1],b[0],b[1]);
    front.addColorStop(0,["#876046","#226861","#34608a","#62388b","#8e423d","#5c5681"][world]);
    front.addColorStop(.55,"#26263e");
    front.addColorStop(1,"#111326");
    face(a,b,c,e,front);
    if(sx>=.85 && sy>=.45){
      const count=Math.floor(sx/.26);
      for(let n=0;n<count;n++){
        if((n+world+Math.round(x*5))%4===0)continue;
        const u=x+(n+.3)*sx/count, v=y+sy*.45;
        const pane=(pad,color)=>face(project(u-pad,v-pad,d),project(u+.1+pad,v-pad,d),
          project(u+.1+pad,v+.09+pad,d),project(u-pad,v+.09+pad,d),color);
        pane(.035,accent+"42");
        pane(0,n%3===0?"#fff6cd":accent);
      }
    }
    face(e,c,project(x+sx,y+sy-.055,d),project(x,y+sy-.055,d),accent);
  }
  const landmarks=[];
  for(let row=6;row>=0;row--){
    const depth=10+row*7-z;
    if(depth<3||depth>34) continue;
    const center=2.4*Math.sin((10+row*7)*.19);
    ctx.globalAlpha=Math.min(1,(depth-3)/4,(34-depth)/14)*.93;
    for(const side of [-1,1]){
      const x=center+side*(2.6+row%2*.75);
      if(Math.abs(x-eyeX)>depth*w/h*.75+2) continue;
      if(ctx.globalAlpha>.32){
        const [px,py]=project(x,2.1,depth);
        landmarks.push({x:px*width/w,y:py*height/h,slot:2*row+Number(side>0)});
      }
      const d=depth, tier=(row+side+4)%3;
      const line=(coords,color=accent)=>{
        ctx.strokeStyle=color;
        ctx.lineWidth=Math.max(1,focal*.037/d);
        ctx.beginPath();
        coords.forEach(([u,v],i)=>{
          const point=project(x+u,v,d-.08);
          if(i)ctx.lineTo(...point);else ctx.moveTo(...point);
        });
        ctx.stroke();
      };
      block(x-1.15,d-.25,0,2.3,.66,1.6);
      if(world===0){
        // Classical academy with a triangular pediment and stepped portico.
        block(x-1.04,d-.14,.66,2.08,.23,1.4);
        for(let k=0;k<4;k++){
          const u=x-.85+k*.56;
          block(u-.1,d,.89,.2,2.17,.4);
          block(u-.17,d-.05,2.98,.34,.18,.5);
        }
        block(x-1.12,d-.1,3.16,2.24,.19,1.3);
        const peak=project(x,4,d-.12);
        face(project(x-1.14,3.35,d),project(x+1.14,3.35,d),peak,peak,"#885638");
        line([[-1.16,3.34],[0,4.03],[1.16,3.34]]);
        line([[-.22,3.55],[0,3.48],[.22,3.55]]);
      }else if(world===1){
        const top=3.25+tier*.6;
        block(x-.69,d,.66,1.38,top-.66,1);
        for(const y of [top,top+.61]){
          block(x-.98,d-.12,y,1.96,.14,1.2);
          block(x-.48,d+.07,y+.14,.96,.47,.86);
          line([[-1.08,y+.32],[-.77,y+.12],[.77,y+.12],[1.08,y+.32]]);
        }
        block(x-.055,d+.3,top+1.22,.11,.63,.15);
        const [tx,ty]=project(x,top-.6,d);
        ctx.font="bold "+Math.round(.8*focal/d)+"px serif";
        ctx.textAlign="center";ctx.fillStyle=accent;
        ctx.fillText(["A","文","Ж","Ω","あ","Б"][(row*2+(side+1)/2)%6],tx,ty);
        line([[-.35,1.2],[-.35,top-1.25],[.35,top-1.25],[.35,1.2],[-.35,1.2]]);
      }else if(world===2){
        // Staggered archive floors and illuminated indexing strips.
        for(let k=0;k<5+tier;k++){
          const u=x+(k%2?.16:-.16),y=.67+k*.53;
          block(u-.86,d,y,1.72,.48,1.05);
          block(u-.68,d-.04,y+.13,.28,.12,.05);
          line([[u-x-.23,y+.24],[u-x+.63,y+.24]]);
        }
      }else if(world===3){
        for(const k of [-1,1]){
          block(x+k*.77-.13,d,.66,.26,2.45,.55);
          line([[k*.77,1],[k*.77,2.32],[k*.41,2.67]]);
        }
        block(x-.42,d,.66,.84,1.12,.85);
        const a=project(x,4.5,d),b=project(x+.66,3.34,d),c=project(x,2.18,d);
        const e=project(x-.66,3.34,d),f=project(x,3.34,d-.55);
        face(a,b,c,f,"#713bd2");face(a,e,c,f,"#bc91ff");face(e,f,c,c,"#633e91");
        line([[0,4.5],[.66,3.34],[0,2.18],[-.66,3.34],[0,4.5]]);
      }else if(world===4){
        block(x-.97,d+.3,.66,1.94,1.75,.8);
        for(const k of [-1,1]){
          const u=x+k*.72;
          block(u-.31,d,.66,.62,2.73,.86);
          block(u-.39,d-.08,3.39,.78,.31,1);
          for(const v of [-.3,0,.3])block(u+v-.09,d,3.7,.18,.32,.32);
          line([[k*.72,2.35],[k*.72,2.93]]);
        }
        line([[-.29,.66],[-.29,1.67],[0,2],[.29,1.67],[.29,.66]]);
        block(x-.04,d+.4,2.41,.08,1.92,.1);
        const tip=project(x+side*.69,4.11,d);
        face(project(x,4.33,d),tip,tip,project(x,3.85,d),accent);
      }else{
        const top=2.85+tier*.28;
        block(x-.62,d,.66,1.24,.88,1);
        block(x-.11,d,1.54,.22,top-1.54,.42);
        line([[-.58,1.54],[0,top],[.58,1.54]]);
        const dish=Array.from({length:17},(_,i)=>{
          const u=i/8-1;
          return [u,top+.68*u*u+side*.37*u];
        });
        ctx.beginPath();
        for(const [u,v] of dish)ctx.lineTo(...project(x+u,v,d-.08));
        ctx.fillStyle="#352e61ba";ctx.fill();
        line(dish);
        line([[-.72,dish[2][1]],[-side*.33,top+1.13],[.72,dish[14][1]]]);
        for(const r of [.35,.62,.89])line(Array.from({length:11},(_,i)=>{
          const a=i*.16-.8-side*.33;
          return [-side*.33+r*Math.sin(a),top+1.13+r*Math.cos(a)];
        }));
      }
    }
  }
  ctx.globalAlpha=1;
  return landmarks.reverse();
}

export function settlementCamera(world,p,w,h,simple){
  const z=simple?p*80:(p-.32)*66;
  const eyeX=simple?3*Math.sin(z*.1):2.4*Math.sin(z*.19);
  const pitch=simple?0:(w<h?.25:.105);
  const focal=h*(simple?.73:.78125);
  const base=h*(simple?(w<h?.31:.42):.5);
  const eyeY=simple?3:2.2+.18*Math.sin(z*.42);
  const accent=["#ffc985","#a4fff0","#c7e6ff","#d692ff","#ff9064","#cbbcff"][world];
  function project(x,y,d){
    const v=y-eyeY;
    const depth=d*Math.cos(pitch)-v*Math.sin(pitch);
    return [w/2+focal*(x-eyeX)/depth,base-focal*(v*Math.cos(pitch)+d*Math.sin(pitch))/depth];
  }
  return {project,eyeX,z,accent,focal};
}
