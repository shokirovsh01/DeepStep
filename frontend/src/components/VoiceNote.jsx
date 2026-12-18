import { useEffect, useRef, useState } from "react";
import { api } from "../api/client";

async function convert(blob) {
  const ctx = new OfflineAudioContext(1, 1, 16000);
  const audio = await ctx.decodeAudioData(await blob.arrayBuffer());
  const samples = audio.getChannelData(0).subarray(0, 480000);
  if (samples.length < 3200) throw new Error("short");
  const bytes = new DataView(new ArrayBuffer(samples.length * 2));
  samples.forEach((v, i) => bytes.setInt16(i*2, Math.max(-1, Math.min(1, v))*32767, true));
  return new Blob([bytes.buffer]);
}

export function VoicePlayer({endpoint, message}) {
  const [src, setSrc] = useState("");
  const [state, setState] = useState("");
  async function load() {
    setState("Загрузка…");
    try {
      const data = await api(endpoint + "?voice=" + message.id);
      setSrc("data:audio/wav;base64," + data.wav);
    } catch { setState("Повторить загрузку"); }
  }
  return src ? <audio className="max-w-full w-60" controls autoPlay src={src} /> :
    <button type="button" className="choice-pill" disabled={state==="Загрузка…"} onClick={load}>
      ▶ {state || "Слушать · " + message.voice_seconds + " с"}
    </button>;
}

function release(session) {
  clearInterval(session.timer);
  if (session.rec?.state === "recording") session.rec.stop();
  session.stream?.getTracks().forEach(track => track.stop());
  if (session.url) URL.revokeObjectURL(session.url);
}

export function VoiceRecorder({disabled, onChange}) {
  const current = useRef(null);
  const [status, setStatus] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  useEffect(() => () => {
    if (current.current) release(current.current);
    current.current = null;
  }, []);

  function cancel() {
    const session = current.current;
    current.current = null;
    if (session) release(session);
    setUrl("");
    onChange(null);
    setStatus("");
  }

  async function start() {
    const session = {};
    current.current = session;
    setError("");
    setStatus("waiting");
    function fail() {
      if (current.current !== session) return;
      cancel();
      setError("Запись не получилась. Проверь доступ к микрофону и запиши хотя бы секунду.");
    }
    try {
      session.stream = await navigator.mediaDevices.getUserMedia({audio:true});
      if (current.current !== session) return release(session);
      const rec = new MediaRecorder(session.stream);
      session.rec = rec;
      const chunks = [];
      rec.ondataavailable = e => chunks.push(e.data);
      rec.onerror = fail;
      rec.onstop = async () => {
        if (current.current !== session) return;
        release(session);
        setStatus("processing");
        try {
          const blob = new Blob(chunks, {type:rec.mimeType});
          const pcm = await convert(blob);
          if (current.current !== session) return;
          session.url = URL.createObjectURL(blob);
          setUrl(session.url);
          onChange(pcm);
          setStatus("ready");
        } catch { fail(); }
      };
      rec.start();
      setStatus("recording");
      setElapsed(0);
      const started = Date.now();
      session.timer = setInterval(() => {
        const seconds = Math.floor((Date.now()-started)/1000);
        setElapsed(seconds);
        if (seconds >= 30) release(session);
      }, 250);
    } catch { fail(); }
  }
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder || !window.OfflineAudioContext)
    return <small>Для записи нужен браузер с поддержкой микрофона и HTTPS или localhost.</small>;
  return <div className="flex flex-wrap items-center gap-2 text-sm">
    {!status && <button className="choice-pill" type="button" disabled={disabled} onClick={start}>🎙 Записать голосовое</button>}
    {status==="waiting" && "Доступ к микрофону…"}
    {status==="processing" && "Обработка…"}
    {status==="recording" && <button className="choice-pill" type="button" onClick={()=>release(current.current)}>🔴 Стоп · {elapsed} / 30 с</button>}
    {url && <audio controls className="max-w-full w-60" src={url}/>}
    {status && <button type="button" disabled={disabled} className="p-2 underline" onClick={cancel}>{url ? "Удалить запись" : "Отмена"}</button>}
    {error && <span role="alert">{error}</span>}
  </div>;
}
