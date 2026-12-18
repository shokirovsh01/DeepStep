const stations=[
  {name:"Aurora",beat:1.5,roots:[0,-5,-3,-7],pattern:[12,19,24,16,19,28,24,19],color:"#a6f0df"},
  {name:"Pulsar",beat:.68,roots:[0,3,-2,-5],pattern:[0,12,7,15,19,12,22,19],color:"#ffbc8b"},
  {name:"Nebula",beat:2.4,roots:[-5,0,-7,-2],pattern:[19,24,26,31,19,14,12,7],color:"#cbafff"}
];
const words={
  ru:["Космическое радио","Включить","Пауза","Громкость","Закрыть","Голосовая комната активна","Не удалось включить звук","Спокойный фон","Ритм для работы","Глубокий космос"],
  en:["Space radio","Play","Pause","Volume","Close","Voice room active","Audio unavailable","Calm ambience","Focus beats","Deep space"],
  tg:["Радиои кайҳонӣ","Навохтан","Таваққуф","Баландии садо","Пӯшидан","Ҳуҷраи овозӣ фаъол аст","Садо дастрас нест","Оромӣ","Ритми кор","Кайҳони дур"]
};
const listeners=new Set();
const rooms=new Set();
let state={index:0,volume:30,playing:false,locked:false,error:false};
try{
  const {index,volume}=JSON.parse(localStorage.getItem("deepstep.radio")||"{}");
  if(Number.isInteger(index)&&stations[index]&&Number.isInteger(volume)&&volume>=0&&volume<=100)
    state={...state,index,volume};
}catch{ /* Storage can be disabled. */ }
const subscribe=fn=>{listeners.add(fn);return ()=>listeners.delete(fn)};
const snapshot=()=>state;
function update(patch){
  state={...state,...patch};
  listeners.forEach(fn=>fn());
  if("volume" in patch||"index" in patch){
    try{localStorage.setItem("deepstep.radio",JSON.stringify({index:state.index,volume:state.volume}))}catch{/* optional */}
  }
}

let audio,bus,timer;
let narrating=false;
const gainFor=volume=>volume/100*(narrating?.12:1);
export function narration(active){
  narrating=active;
  if(bus)bus.gain.setTargetAtTime(gainFor(state.volume),audio.currentTime,.045);
}
export const inVoiceRoom=()=>rooms.size>0;
function stop(){
  clearInterval(timer);
  if(audio){
    const old=audio;
    bus?.gain.setTargetAtTime(0,old.currentTime,.018);
    setTimeout(()=>old.close().catch(()=>{}),110);
    audio=bus=null;
  }
  update({playing:false});
}
export function voicePriority(room,active){
  if(active)rooms.add(room);else rooms.delete(room);
  if(active)window.dispatchEvent(new Event("deepstep:voice-start"));
  if(rooms.size&&audio)stop();
  update({locked:rooms.size>0});
}
function start(index){
  if(rooms.size)return;
  stop();
  update({index,error:false});
  try{
    const ctx=new AudioContext();
    audio=ctx;
    const master=ctx.createGain();
    bus=master;
    master.gain.value=gainFor(state.volume);
    master.connect(ctx.destination);
    const {beat,roots,pattern}=stations[index];
    let step=0,next=ctx.currentTime+.05;
    function note(pitch,at,length,amplitude,attack){
      const wave=ctx.createOscillator(),env=ctx.createGain();
      wave.frequency.value=146.83*2**(pitch/12);
      env.gain.setValueAtTime(0,at);
      env.gain.linearRampToValueAtTime(amplitude,at+attack);
      env.gain.exponentialRampToValueAtTime(.0001,at+length);
      wave.connect(env).connect(master);
      wave.start(at);wave.stop(at+length+.01);
    }
    function schedule(){
      if(ctx!==audio)return;
      next=Math.max(next,ctx.currentTime+.015);
      while(next<ctx.currentTime+3){
        const bar=Math.floor(step/8);
        const root=roots[bar%4];
        if(step%8===0){
          for(const interval of [-12,0,7,14])note(root+interval,next,beat*6,.095,beat*1.2);
        }
        if(index!==2||step%2===0){
          const pitch=root+pattern[(step+2*Math.floor(bar/4))%8];
          note(pitch,next,beat*2,.105,index===1?.018:.16);
          note(pitch+12,next+beat*.75,beat*2,.024,.09);
        }
        if(index===1&&step%2===0)note(root-12,next,.37,.19,.012);
        step++;next+=beat/2;
      }
    }
    schedule();timer=setInterval(schedule,600);
    update({playing:true});
    ctx.resume().catch(()=>{if(audio===ctx){stop();update({error:true})}});
  }catch{stop();update({error:true})}
}
if(typeof window!=="undefined")window.addEventListener("pagehide",stop);

export {stations, words, subscribe, snapshot, start, stop, update, bus, gainFor, audio};
