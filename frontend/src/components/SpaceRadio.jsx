import {useRef,useSyncExternalStore} from "react";
import {createPortal} from "react-dom";
import {useI18n} from "../context/useI18n";
import "./radio.css";

import {stations, words, subscribe, snapshot, start, stop, update, bus, gainFor, audio} from "./radioEngine";

export default function SpaceRadio({className}){
  const {lang}=useI18n();
  const t=words[lang]||words.ru;
  const dialog=useRef(null);
  const {index,volume,playing,locked,error}=useSyncExternalStore(subscribe,snapshot);
  return <>
    <button type="button" className={className+" radio-toggle"} aria-label={t[0]} title={t[0]} data-on={playing} onClick={()=>dialog.current.showModal()}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <path d="M3 10v4M7 6v12M12 3v18M17 7v10M21 10v4"/>
      </svg>
    </button>
    {createPortal(<dialog className="radio-panel" ref={dialog} aria-label={t[0]} style={{"--signal":stations[index].color}}>
      <button type="button" className="radio-close" aria-label={t[4]} onClick={()=>dialog.current.close()}>×</button>
      <h2>{t[0]}</h2>
      <div className="radio-spectrum" aria-hidden="true" data-on={playing}>
        {Array.from({length:31},(_,i)=><i key={i} style={{height:10+48*Math.abs(Math.sin(i*1.79))*Math.sin(i/30*Math.PI),animationDelay:-i*.13+"s"}}/>)}
      </div>
      {stations.map((s,i)=><button key={s.name} className="radio-station" aria-pressed={index===i}
        onClick={()=>{if(index!==i){if(playing)start(i);else update({index:i})}}}>
        <strong>{s.name}</strong><span>{t[7+i]}</span>
      </button>)}
      <label>{t[3]} · {volume}%<input type="range" min="0" max="100" value={volume} onChange={e=>{
        const value=Number(e.target.value);
        if(bus)bus.gain.setTargetAtTime(gainFor(value),audio.currentTime,.025);
        update({volume:value});
      }}/></label>
      <button className="radio-play" disabled={locked} onClick={()=>playing?stop():start(index)}>{locked?t[5]:playing?t[2]:t[1]}</button>
      {error&&<p role="alert">{t[6]}</p>}
    </dialog>,document.body)}
  </>;
}

