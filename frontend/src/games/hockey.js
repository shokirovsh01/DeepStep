const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
export const stepTime=1/180;
export function serve(game,dir){
  game.paddles=[510,90].map(y=>({x:180,y,tx:180,ty:y}));
  game.puck={x:180,y:300,vx:(Math.random()-.5)*220,vy:dir*270};
  game.delay=0.75;
  game.idle=0;
  game.anchor={x:180,y:300,time:0};
}
export function match(){
  const game={score:[0,0]};
  serve(game,1);
  return game;
}
function paddle(p,i,speed,ball,live){
  const dx=clamp(p.tx,26,334)-p.x;
  const dy=clamp(p.ty,26+300*(1-i),274+300*(1-i))-p.y;
  const k=Math.min(1,speed*stepTime/(Math.hypot(dx,dy)||1));
  p.x+=dx*k;
  p.y+=dy*k;
  if(!live)return;
  const d=Math.hypot(ball.x-p.x,ball.y-p.y);
  if(d>=39)return;
  const nx=d?(ball.x-p.x)/d:0,ny=d?(ball.y-p.y)/d:i?1:-1;
  ball.x=p.x+39*nx;
  ball.y=p.y+39*ny;
  const incoming=(ball.vx-dx*k/stepTime)*nx+(ball.vy-dy*k/stepTime)*ny;
  if(incoming<0){
    ball.vx-=1.92*incoming*nx;
    ball.vy-=1.92*incoming*ny;
  }
}
export function step(g,bot){
  if(g.score.includes(5))return;
  const b=g.puck;
  const top=g.paddles[1];
  if(bot){
    const attack=b.y<245;
    top.tx=attack?b.x:180+(b.x-180)*0.52;
    top.ty=attack?b.y-8:64;
  }
  const live=g.delay<=0;
  g.paddles.forEach((p,i)=>paddle(p,i,i&&bot?bot:1000,b,live));
  if(!live){g.delay-=stepTime;return}
  // A puck pinned against a rail gets a neutral face-off.
  if(Math.hypot(b.x-g.anchor.x,b.y-g.anchor.y)>18){
    g.anchor={x:b.x,y:b.y,time:0};
  }else if((g.anchor.time+=stepTime)>2.5){
    serve(g,b.y>300?-1:1);
    return;
  }
  const scale=Math.min(.9996,870/(Math.hypot(b.vx,b.vy)||1));
  b.vx*=scale;b.vy*=scale;
  g.idle=Math.abs(b.vy)<35?g.idle+stepTime:0;
  if(g.idle>1.5)b.vy=b.y>300?-145:145;
  b.x+=b.vx*stepTime;b.y+=b.vy*stepTime;
  if(b.x<13||b.x>347){
    b.vx=(b.x<13?1:-1)*Math.abs(b.vx);
    b.x=clamp(b.x,13,347);
  }
  if(b.x<120||b.x>240){
    if(b.y<13||b.y>587){
      b.vy=(b.y<13?1:-1)*Math.abs(b.vy);
      b.y=clamp(b.y,13,587);
    }
  }else if(b.y<=0||b.y>=600){
    const winner=b.y<=0?0:1;
    g.score[winner]++;
    serve(g,winner?-1:1);
    return true;
  }
}
