import {useCallback,useEffect,useRef,useState} from "react";
import {inVoiceRoom,narration} from "../components/radioEngine";

export function spokenMath(text){
  return text.replace(/м\/с/g,"метров в секунду").replace(/км\/ч/g,"километров в час")
    .replace(/(\d)\s*\/\s*(?=\d)/g,"$1 разделить на ")
    .replace(/(\d)\s*[-−](?=\s*\d)/g,"$1 минус ")
    .replace(/[+]/g," плюс ").replace(/=/g," равно ").replace(/[×·]/g," умножить на ")
    .replace(/(\d*)x\b/g,"$1 икс ").replace(/[*_#\x60]/g," ").replace(/\s+/g," ").trim();
}

export function useLumiSpeech(message,task,hidden,exam=false){
  const synth=window.speechSynthesis;
  const supported=Boolean(synth && window.SpeechSynthesisUtterance);
  const current=useRef(null);
  const [speaking,setSpeaking]=useState("");
  const [error,setError]=useState("");
  const [slow,setSlow]=useState(false);
  const [auto,setAuto]=useState(exam);
  if(hidden && !exam && auto)setAuto(false);
  const stop=useCallback(()=>{
    if(!current.current)return;
    current.current=null;
    synth.cancel();
    narration(false);
    setSpeaking("");
  },[synth]);

  const play=useCallback((kind,content)=>{
    stop();
    setError("");
    if(!supported)return;
    if(inVoiceRoom()){setError("Сначала выйди из голосовой комнаты.");return}
    const text=spokenMath(content);
    const chunks=text.match(/.{1,150}(?:\s|$)|\S+/g)||[];
    const fail=()=>{
      stop();
      setAuto(false);
      setError("Не удалось озвучить. Проверь русский голос в настройках устройства.");
    };
    function read(){
      try{
        const part=chunks.shift();
        if(!part){
          current.current=null;
          setSpeaking("");
          narration(false);
          return;
        }
        const utterance=new SpeechSynthesisUtterance(part);
        utterance.lang="ru-RU";
        const voices=synth.getVoices().filter(v=>/^ru(-|_|$)/i.test(v.lang));
        const voice=voices.find(v=>v.localService)||voices[0];
        if(voice)utterance.voice=voice;
        utterance.rate=slow?.75:1;
        utterance.pitch=1.07;
        current.current=utterance;
        utterance.onend=()=>{if(current.current===utterance)read()};
        utterance.onerror=()=>{if(current.current===utterance)fail()};
        setSpeaking(kind);
        narration(true);
        synth.speak(utterance);
      }catch{fail()}
    }
    read();
  },[stop,supported,synth,slow]);

  useEffect(()=>{
    const interrupt=()=>{stop();setAuto(false)};
    window.addEventListener("pagehide",interrupt);
    window.addEventListener("deepstep:voice-start",interrupt);
    return ()=>{
      window.removeEventListener("pagehide",interrupt);
      window.removeEventListener("deepstep:voice-start",interrupt);
      stop();
    };
  },[stop]);
  useEffect(()=>{
    if(hidden || !auto)return;
    const frame=requestAnimationFrame(()=>play("tip",message));
    return ()=>{cancelAnimationFrame(frame);stop()};
  },[message,task,hidden,auto,play,stop,exam]);

  return {speaking,supported,play,stop,controls:supported?<div className="lumi-speech">
    {speaking?<button type="button" onClick={stop}>■ Остановить</button>:<>
      <button type="button" onClick={()=>play("tip",message)}>▶ Слушать</button>
      {task&&<button type="button" onClick={()=>play("task",task)}>Читать условие</button>}
    </>}
    <label><input type="checkbox" checked={slow} onChange={e=>setSlow(e.target.checked)}/> Медленнее</label>
    <label><input type="checkbox" checked={auto} onChange={e=>setAuto(e.target.checked)}/> {exam?"Читать вопросы":"Озвучивать советы"}</label>
    {error&&<small role="status">{error}</small>}
  </div>:null};
}
