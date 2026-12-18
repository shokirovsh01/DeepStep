import {useEffect,useRef,useState} from "react";
import {match,step,stepTime} from "./hockey.js";
import "./ice.css";

export default function Hockey(){
  const [choice,level]=useState(315);
  const [bot,opponent]=useState(315);
  const [phase,set]=useState("ready");
  const [score,points]=useState([0,0]);
  const rink=useRef(null),game=useRef(null);
  const playing=phase==="play",paused=phase==="pause";
  const rival=(phase==="ready"?choice:bot)?"Бот":"Розовые";
  const winner=score[0]===5?"Победа голубых!":bot?"Победа бота":"Победа розовых!";
  function start(){
    opponent(choice);
    game.current=match();
    points([0,0]);set("play");
    rink.current.focus({preventScroll:true});
    rink.current.scrollIntoView({block:"center"});
  }
  useEffect(()=>{
    if(!playing)return;
    const el=rink.current,g=game.current;
    const nodes=el.querySelectorAll("[data-disc]");
    const fingers=new Map(),keys=new Set();
    function move(e){
      const r=el.getBoundingClientRect();
      const x=(e.clientX-r.left)*360/r.width,y=(e.clientY-r.top)*600/r.height;
      if(e.type==="pointerdown"){
        el.setPointerCapture(e.pointerId);
        fingers.set(e.pointerId,bot||y>=300?0:1);
      }
      const index=fingers.get(e.pointerId)??(e.pointerType==="mouse"?0:null);
      if(index===null)return;
      const p=g.paddles[index];
      p.tx=x;p.ty=y;
    }
    function up(e){fingers.delete(e.pointerId)}
    function blur(){set("pause")}
    function key(e){
      if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","KeyA","KeyW","KeyS","KeyD","Space"].includes(e.code))return;
      e.preventDefault();
      if(e.code==="Space"&&e.type==="keydown")blur();
      if(e.type==="keydown")keys.add(e.code);else keys.delete(e.code);
    }
    function drive(p,left,right,up,down){
      const x=Number(keys.has(right))-Number(keys.has(left));
      const y=Number(keys.has(down))-Number(keys.has(up));
      if(x||y){p.tx=p.x+x*3;p.ty=p.y+y*3}
    }
    let last=performance.now(),acc=0,frame;
    function draw(now){
      acc+=Math.min(.055,(now-last)/1000);last=now;
      while(acc>=stepTime){
        drive(g.paddles[0],"ArrowLeft","ArrowRight","ArrowUp","ArrowDown");
        if(!bot)drive(g.paddles[1],"KeyA","KeyD","KeyW","KeyS");
        if(step(g,bot)){
          points([...g.score]);
          if(g.score.includes(5)){set("end");return}
        }
        acc-=stepTime;
      }
      [g.puck,...g.paddles].forEach((p,i)=>nodes[i].setAttribute("transform","translate("+p.x+" "+p.y+")"));
      frame=requestAnimationFrame(draw);
    }
    const handlers={pointerdown:move,pointermove:move,pointerup:up,pointercancel:up,keydown:key,keyup:key};
    for(const [name,fn] of Object.entries(handlers))el.addEventListener(name,fn);
    window.addEventListener("blur",blur);
    frame=requestAnimationFrame(draw);
    return ()=>{
      cancelAnimationFrame(frame);
      for(const [name,fn] of Object.entries(handlers))el.removeEventListener(name,fn);
      window.removeEventListener("blur",blur);
    };
  },[playing,bot]);
  return <div className="ice">
    <div className="ice-board">
      <div aria-live="polite"><span>Голубые {score[0]}</span><button disabled={!playing&&!paused} onClick={()=>{set(playing?"pause":"play");rink.current.focus()}}>{paused?"Продолжить":"Пауза"}</button><span>{score[1]} {rival}</span></div>
      <svg viewBox="0 0 360 600" ref={rink} tabIndex={0} aria-label="Поле аэрохоккея">
        <defs>
          <pattern id="holes" width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="6" cy="6" r="1" fill="#fff" opacity=".12"/></pattern>
          {["#fff0be","#28eaff","#ff477d"].map((color,i)=><radialGradient key={color} id={"pad"+i} cx=".35" cy=".24" r=".8"><stop stopColor="white"/><stop offset=".45" stopColor={color}/><stop offset="1" stopColor={["#ffab46","#0068ba","#ac125b"][i]}/></radialGradient>)}
        </defs>
        <rect width="360" height="600" fill="url(#holes)"/>
        <g fill="none" stroke="#8fbaff" opacity=".6"><path d="M0 300H360"/><circle cx="180" cy="300" r="64"/><circle cx="180" cy="300" r="74" strokeDasharray="1 7"/></g>
        {["#ff5088","#34eaff"].map((color,i)=><g key={color} transform={i?"translate(360 600) rotate(180)":""} stroke={color} fill="none">
          <path d="M72 0a108 108 0 0 0 216 0" opacity=".55"/><path d="M107 2H253" strokeWidth="9"/>
          <path d="M160 195l20-10 20 10m-40 9 20-10 20 10" opacity=".4"/>
        </g>)}
        {[300,510,90].map((y,i)=><g data-disc="" key={y} transform={"translate(180 "+y+")"}>
          <circle cy="4" r={i?26:13} fill="#0009"/>
          <circle r={i?26:13} fill={"url(#pad"+i+")"} stroke="white"/>
          {!!i&&<circle r="16" fill={"url(#pad"+i+")"} stroke="#0006" strokeWidth="3"/>}
        </g>)}
      </svg>
      {!playing&&<div className="ice-cover">
        <strong>{paused?"Пауза":phase==="end"?winner:"До пяти голов"}</strong>
        {!paused&&<select aria-label="Соперник" value={choice} onChange={e=>level(Number(e.target.value))}>
          <option value="190">Бот · новичок</option><option value="315">Бот · обычный</option><option value="460">Бот · эксперт</option><option value="0">Вдвоём на устройстве</option>
        </select>}
        <button onClick={()=>{if(paused){set("play");rink.current.focus()}else start()}}>{paused?"Продолжить":phase==="end"?"Реванш":"Начать матч"}</button>
        {paused&&<button onClick={()=>{set("ready");points([0,0])}}>Выйти из матча</button>}
      </div>}
    </div>
    <p>Голубая бита внизу. Веди её пальцем, мышью или стрелками. Вдвоём используйте два пальца на разных половинах поля или стрелки и WASD. Для паузы нажми пробел.</p>
  </div>;
}
