import {SoundCheck,PairPad} from "./VoiceExtras";
import {voicePriority} from "./radioEngine";
import {useEffect,useRef,useState} from "react";
import {api,getAccessToken,websocketUrl,tryRefresh} from "../api/client";
import "./voice.css";

function Picture({stream,title}){
  const ref=useRef(null);
  useEffect(()=>{
    const element=ref.current;
    element.srcObject=stream;
    return ()=>{element.srcObject=null;};
  },[stream]);
  return <figure className="min-w-0 rounded-xl bg-black/40 p-2">
    <video ref={ref} autoPlay muted playsInline controls className="w-full max-h-[60vh] rounded-lg"/>
    <figcaption className="p-1 text-sm">{title}</figcaption>
  </figure>;
}

function stop(session){
  if(!session)return;
  session.stopped=true;
  session.visual?.getTracks().forEach(t=>t.stop());
  clearInterval(session.pulse);
  clearTimeout(session.timeout);
  session.socket?.close();
  session.stream?.getTracks().forEach(track=>track.stop());
  for(const peer of session.peers.values()){
    peer.pc.close();
    peer.audio.srcObject=null;
  }
  session.peers.clear();
}

export default function VoiceRoom({kind,id}){
  const [preview,show]=useState(null);
  const [choosing,choose]=useState(false);
  const [incoming,receive]=useState(null);
  const current=useRef(null);
  const [phase,status]=useState("idle");
  const [muted,mute]=useState(false);
  const [people,list]=useState([]);
  const [error,warn]=useState("");
  const [blocked,unlock]=useState(false);
  useEffect(()=>{
    if(phase==="idle")return;
    voicePriority(current,true);
    return ()=>voicePriority(current,false);
  },[phase,kind,id]);
  function leave(message=""){
    receive(null);show(null);choose(false);
    stop(current.current);
    current.current=null;
    status("idle");list([]);mute(false);warn(message);unlock(false);
  }
  useEffect(()=>{
    const hide=()=>leave();
    window.addEventListener("pagehide",hide);
    return ()=>{window.removeEventListener("pagehide",hide);stop(current.current);current.current=null};
  },[kind,id]);

  async function join(){
    if(current.current)return;
    if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection){
      warn("Открой комнату в Chrome или Safari через HTTPS либо localhost.");
      return;
    }
    const s={peers:new Map(),stopped:false};
    current.current=s;
    status("joining");warn("");
    const fail=message=>{if(!s.stopped)leave(message)};
    const render=()=>{
      if(!s.stopped)list([...s.peers.values()].map(p=>({name:p.name,id:p.id,muted:p.muted,visual:p.visual,video:p.video,state:p.pc.connectionState})));
    };
    const send=(op,to,payload)=>{
      if(s.socket?.readyState===1)s.socket.send(JSON.stringify({op,to,payload}));
    };
    try{
      s.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
      if(s.stopped){stop(s);return}
      s.stream.getAudioTracks()[0].onended=()=>fail("Микрофон отключён. Подключись заново.");
      s.timeout=setTimeout(()=>fail("Нет ответа от комнаты. Попробуй ещё раз."),18000);
      await api("/users/presence/",{method:"POST"});
      if(s.stopped)return;
      const socket=new WebSocket(websocketUrl("/ws/chess/voice/"+kind+"/"+id+"/"));
      s.socket=socket;
      socket.onopen=()=>socket.send(JSON.stringify({token:getAccessToken()}));
      socket.onclose=e=>fail(e.code===4403?"Доступ к комнате закрыт.":"Связь прервалась. Войди снова.");
      function attach(m){
        const pc=new RTCPeerConnection({iceServers:s.ice});
        const audio=new Audio();
        audio.autoplay=true;
        audio.setAttribute("playsinline","");
        const p={id:m.peer,name:m.name,muted:m.muted,visual:m.visual,pc,audio,pending:[]};
        s.peers.set(m.peer,p);
        pc.ontrack=e=>{
          if(e.track.kind==="video"){
            p.video=new MediaStream([e.track]);
            render();
            return;
          }
          audio.srcObject=new MediaStream([e.track]);
          audio.play().catch(()=>{if(!s.stopped)unlock(true)});
        };
        pc.onconnectionstatechange=render;
        pc.onicecandidate=e=>{if(e.candidate)send("ice",m.peer,e.candidate)};
        pc.addTrack(s.stream.getAudioTracks()[0],s.stream);
        render();
        return p;
      }
      async function handle(m){
        if(s.stopped||!m.op)return;
        if(m.op==="draft"){receive(m);return}
        if(m.op==="joined"||m.op==="pong"){
          s.last=Date.now();
          if(m.expires*1000-Date.now()<65000 && !s.refreshing){
            if(s.renewed===m.expires && m.op==="pong")return;
            s.renewed=m.expires;
            s.refreshing=true;
            tryRefresh().then(ok=>{
              if(ok&&!s.stopped&&socket.readyState===1)socket.send(JSON.stringify({op:"ping",token:getAccessToken()}));
            }).catch(()=>{}).finally(()=>{s.refreshing=false});
          }
        }
        if(m.op==="joined"){
          s.self=m.peer;s.ice=m.ice;s.last=Date.now();
          clearTimeout(s.timeout);status("active");
          s.pulse=setInterval(()=>{
            if(Date.now()-s.last>40000)return fail("Связь потеряна. Войди заново.");
            if(socket.readyState===1)socket.send(JSON.stringify({op:"ping",token:getAccessToken()}));
          },12000);
          return;
        }
        if(m.op==="pong")return;
        const existing=s.peers.get(m.peer);
        if(m.op==="left"){
          if(existing){existing.pc.close();existing.audio.srcObject=null;s.peers.delete(m.peer);render()}
          return;
        }
        if(m.op==="visual"){
          if(existing){existing.visual=m.visual;render()}
          return;
        }
        if(m.op==="mute"){
          if(existing){existing.muted=m.muted;render()}
          return;
        }
        if(m.op==="hello")send("here",m.peer);
        if(!existing && !["hello","here","offer"].includes(m.op))return;
        const p=existing||attach(m);
        const pc=p.pc;
        if(m.op==="hello"||m.op==="here"){
          if(!existing && s.self<m.peer){
            p.sender=pc.addTransceiver("video",{direction:"sendrecv"}).sender;
            if(s.visual)await p.sender.replaceTrack(s.visual.getVideoTracks()[0]);
            await pc.setLocalDescription(await pc.createOffer());
            send("offer",m.peer,pc.localDescription);
          }
        }else if(m.op==="ice"){
          if(pc.remoteDescription)await pc.addIceCandidate(m.payload);
          else if(p.pending.length<50)p.pending.push(m.payload);
        }else if(m.op==="offer"||m.op==="answer"){
          await pc.setRemoteDescription({type:m.op,sdp:m.payload.sdp});
          for(const candidate of p.pending.splice(0))await pc.addIceCandidate(candidate);
          if(m.op==="offer"){
            const visual=pc.getTransceivers().find(t=>t.receiver.track.kind==="video");
            if(visual){
              visual.direction="sendrecv";
              p.sender=visual.sender;
              if(s.visual)await p.sender.replaceTrack(s.visual.getVideoTracks()[0]);
            }
            await pc.setLocalDescription(await pc.createAnswer());
            send("answer",m.peer,pc.localDescription);
          }
        }
      }
      let chain=Promise.resolve();
      socket.onmessage=e=>{
        chain=chain.then(()=>handle(JSON.parse(e.data))).catch(()=>{
          if(!s.stopped)warn("Не удалось подключить участника. Попробуйте перезайти.");
        });
      };
    }catch(e){
      fail(e.name==="NotAllowedError"?"Разреши доступ к микрофону в настройках браузера.":e.name==="NotFoundError"?"Микрофон не найден.":"Не удалось войти. Проверь микрофон и подключение.");
    }
  }
  function endVisual(s){
    if(!s || s.stopped)return;
    const stream=s.visual;
    s.visual=null;
    show(null);
    stream?.getTracks().forEach(t=>t.stop());
    for(const p of s.peers.values())p.sender?.replaceTrack(null).catch(()=>{});
    if(s.socket.readyState===1)s.socket.send(JSON.stringify({op:"visual",mode:"off"}));
  }

  async function share(mode){
    const s=current.current;
    if(!s || choosing || s.visual)return;
    choose(true);warn("");
    try{
      const media=navigator.mediaDevices;
      const stream=mode==="camera"
        ?await media.getUserMedia({video:{width:{ideal:640},height:{ideal:360},frameRate:{ideal:20}},audio:false})
        :await media.getDisplayMedia({video:{frameRate:{ideal:12,max:24}},audio:false});
      if(s.stopped){stream.getTracks().forEach(t=>t.stop());return}
      const [track]=stream.getVideoTracks();
      s.visual=stream;
      track.onended=()=>{if(s.visual===stream)endVisual(s)};
      await Promise.all([...s.peers.values()].map(p=>p.sender?.replaceTrack(track)));
      if(s.stopped || s.visual!==stream)return;
      show({stream,mode});
      s.socket.send(JSON.stringify({op:"visual",mode}));
    }catch{
      if(!s.stopped){
        endVisual(s);
        warn("Трансляция не началась. Проверь разрешения или выбери источник заново.");
      }
    }finally{if(!s.stopped)choose(false)}
  }

  function toggle(){
    const s=current.current;
    if(!s)return;
    s.stream.getAudioTracks()[0].enabled=muted;
    if(s.socket.readyState===1)s.socket.send(JSON.stringify({op:"mute",muted:!muted}));
    mute(!muted);
  }
  function listen(){
    unlock(false);
    for(const p of current.current?.peers.values()||[]){
      if(p.audio.srcObject)p.audio.play().catch(()=>unlock(true));
    }
  }
  const active=phase==="active";
  return <section className="voice" aria-label="Голосовая комната">
    <div className="voice-head">
      <svg viewBox="0 0 48 48" width="44" aria-hidden="true"><circle cx="24" cy="24" r="23" fill="#887fff44"/>
        <path d="M10 21V27M17 14V34M24 9V39M31 16V32M38 21V27" stroke="#a9f5ea" strokeWidth="3" strokeLinecap="round"/></svg>
      <div><h2>Голосовая комната</h2><p role="status">{active?(muted?"Микрофон выключен":"Микрофон включён")+" · В комнате "+(people.length+1):phase==="joining"?"Подключение…":"Камера и показ экрана включаются отдельно"}</p></div>
    </div>
    {active&&<ul>{people.map(p=><li key={p.id}><strong>{p.name}</strong> · {p.state==="connected"?(p.muted?"Без микрофона":"На связи"):["failed","disconnected"].includes(p.state)?"Нет связи, попробуйте другую сеть":"Соединение…"}</li>)}</ul>}
    <div className="voice-actions">
      {phase==="idle"?<><button onClick={join}>Войти с микрофоном</button><SoundCheck/></>:<>
        {active&&<button onClick={toggle} aria-pressed={muted}>{muted?"Включить микрофон":"Выключить микрофон"}</button>}
        {active && (preview
          ? <button onClick={()=>endVisual(current.current)}>Остановить трансляцию</button>
          : <>
            <button disabled={choosing} onClick={()=>share("camera")}>Включить камеру</button>
            {navigator.mediaDevices?.getDisplayMedia && <button disabled={choosing} onClick={()=>share("screen")}>Показать экран</button>}
          </>)}
        {blocked&&<button onClick={listen}>Включить звук</button>}
        <button className="voice-end" onClick={()=>leave()}>{active?"Выйти":"Отмена"}</button>
      </>}
    </div>
    {active && <div className="mt-3 grid gap-3 sm:grid-cols-2">
      {preview && <Picture stream={preview.stream} title={preview.mode==="camera"?"Моя камера":"Мой экран"}/>}
      {people.map(p=>p.video && ["camera","screen"].includes(p.visual) &&
        <Picture key={p.id} stream={p.video} title={p.name+(p.visual==="screen"?" · Экран":" · Камера")}/>)}
    </div>}

    {active&&<PairPad incoming={incoming} send={payload=>{
      const socket=current.current?.socket;
      if(socket?.readyState!==1||!people.length)return false;
      socket.send(JSON.stringify({op:"draft",payload}));return true;
    }}/>}
    {error&&<p role="alert">{error}</p>}
  </section>;
}


