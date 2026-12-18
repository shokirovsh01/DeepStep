import { useEffect, useRef, useState } from "react";

import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { api } from "../api/client";
import {useMentor} from "./useMentor";
import {MentorPanel} from "./Lumi";
import lumiPortrait from "../assets/stitch-lumi.png";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";

import {useLumiSpeech} from "./useLumiSpeech";
import {inVoiceRoom} from "../components/radioEngine";

const styles=["","Объясни простыми словами.","Используй понятную аналогию.","Покажи на примере.","Разбери решение по шагам.","Веди диалог по методу Сократа. Задавай один наводящий вопрос за раз, дождись ответа. Не выдавай решение."];
const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;

function Tutor({lang,answer,attachment,pending,mode,choose,dictate,replace}){
  const mic=useRef(null);
  const [listening,listen]=useState(false);
  const [warning,warn]=useState("");
  const image=attachment?.type.startsWith("image/");
  const photo=useRef(null);
  const voice=useLumiSpeech(answer,null,!answer);
  useEffect(()=>{
    if(!image)return;
    const url=URL.createObjectURL(attachment);
    photo.current.src=url;
    return ()=>URL.revokeObjectURL(url);
  },[attachment,image]);
  useEffect(()=>{
    function cancel(){
      const r=mic.current;
      if(!r)return;
      mic.current=null;
      r.onresult=r.onerror=r.onend=null;
      r.abort();
      listen(false);
    }
    if(pending)cancel();
    window.addEventListener("pagehide",cancel);
    window.addEventListener("deepstep:voice-start",cancel);
    return ()=>{
      window.removeEventListener("pagehide",cancel);
      window.removeEventListener("deepstep:voice-start",cancel);
      cancel();
    };
  },[pending]);
  function adjust(rotate){
    const src=photo.current;
    const original=src?.src;
    if(!src?.naturalWidth){warn("Дождись загрузки изображения.");return}
    const ratio=Math.min(1,2400/Math.max(src.naturalWidth,src.naturalHeight));
    const w=Math.round(src.naturalWidth*ratio), h=Math.round(src.naturalHeight*ratio);
    const canvas=document.createElement("canvas");
    canvas.width=rotate?h:w;
    canvas.height=rotate?w:h;
    const ctx=canvas.getContext("2d");
    ctx.fillStyle="white";ctx.fillRect(0,0,canvas.width,canvas.height);
    if(rotate){ctx.translate(h,0);ctx.rotate(Math.PI/2)}
    ctx.drawImage(src,0,0,w,h);
    if(!rotate){
      const pixels=ctx.getImageData(0,0,w,h);
      const a=pixels.data;
      for(let i=0;i<a.length;i+=4){
        const light=.299*a[i]+.587*a[i+1]+.114*a[i+2];
        a[i]=a[i+1]=a[i+2]=(light-130)*1.45+142;
      }
      ctx.putImageData(pixels,0,0);
    }
    canvas.toBlob(blob=>{
      if(!blob||photo.current!==src||src.src!==original)return;
      replace(new File([blob],"lesson.jpg",{type:blob.type}));
    },"image/jpeg",.91);
  }
  function record(){
    if(mic.current){mic.current.stop();return}
    if(inVoiceRoom()){warn("Сначала выйди из голосовой комнаты.");return}
    voice.stop();warn("");
    let r;
    try{r=new Recognition()}catch{warn("Диктовка недоступна в этом браузере.");return}
    mic.current=r;
    r.lang=({ru:"ru-RU",en:"en-US",tg:"tg-TJ"})[lang]||"ru-RU";
    r.onresult=e=>{if(mic.current===r)dictate(e.results[0][0].transcript)};
    r.onerror=()=>warn("Не удалось записать вопрос. Проверь разрешение микрофона.");
    r.onend=()=>{mic.current=null;listen(false)};
    try{r.start();listen(true)}catch{r.onend();r.onerror()}
  }
  return <div className="space-y-2">
    <div className="flex flex-wrap gap-2">
      <select className="rounded-xl bg-slate-950 text-white p-2" aria-label="Как объяснить" disabled={pending} value={mode} onChange={e=>choose(Number(e.target.value))}>
        {["Обычный ответ","Простыми словами","Через аналогию","На примере","По шагам","Метод Сократа"].map((s,i)=><option key={s} value={i}>{s}</option>)}
      </select>
      {Recognition&&<button type="button" className="choice-pill" disabled={pending} onClick={record}>{listening?"Завершить запись":"Диктовать вопрос"}</button>}
    </div>
    {warning&&<small role="status">{warning}</small>}
    {image&&<div><img ref={photo} className="rounded-xl max-h-40" alt="Проверь читаемость условия"/>
      <button type="button" disabled={pending} className="choice-pill" onClick={()=>adjust(true)}>Повернуть ↻</button>
      <button type="button" disabled={pending} className="choice-pill" onClick={()=>adjust(false)}>Усилить текст</button>
      <button type="button" disabled={pending} className="choice-pill" onClick={()=>dictate("Сначала перепиши условие с фото. Если символы неясны, спроси меня. Затем объясни решение и проверь ответ.")}>Разобрать и проверить фото</button></div>}
    {answer&&voice.controls}
  </div>;
}

const files = ".txt,.md,.csv,.json,.py,.js,.ts,.html,.css,.xml,.log,.docx,.pdf,.jpg,.jpeg,.png,.webp";

export default function AssistantChat() {
  const model=useMentor();
  const { user, loading } = useAuth();
  const { lang, t } = useI18n();
  const { threadId } = useParams();
  const navigate = useNavigate();
  const [threads, setThreads] = useState([]);
  const [loaded, setLoaded] = useState(null);
  const [mode,choose]=useState(0);
  const [question, setQuestion] = useState("");
  const [attachment, setAttachment] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const requestId = useRef(null);
  const fileInput = useRef(null);
  const scrollTarget = useRef(null);
  const username = user?.username;
  const key = username + ":" + threadId;
  const path = "/assistant/" + encodeURIComponent(threadId || "") + "/";
  const thread = loaded?.key === key ? loaded.data : null;
  const turnCount = thread?.turn_count;

  useEffect(() => {
    if (!username) return;
    let active = true;
    api("/assistant/")
      .then((items) => { if (active) setThreads(items); })
      .catch(() => { if (active) setError("chat.error"); });
    if (threadId) {
      api(path).then((data) => { if (active) setLoaded({ key, data }); })
        .catch(() => { if (active) setError("chat.error"); });
    }
    return () => { active = false; };
  }, [key, path, threadId, username]);

  useEffect(() => {
    if (turnCount || pending) scrollTarget.current?.scrollIntoView({ block: "nearest" });
  }, [turnCount, pending]);

  async function createChat() {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const data = await api("/assistant/", { method: "POST" });
      navigate("/assistant/" + data.id);
    } catch {
      setError("chat.error");
    } finally {
      setPending(false);
    }
  }

  function selectFile(file) {
    requestId.current = null;
    setError("");
    if (file && file.size > 5 * 1024 * 1024) {
      setError("chat.badFile");
      if (fileInput.current) fileInput.current.value = "";
      setAttachment(null);
      return;
    }
    setAttachment(file);
    if (!file && fileInput.current) fileInput.current.value = "";
  }

  async function send(event) {
    event.preventDefault();
    if (pending || !thread || (!question.trim() && !attachment)) return;
    setPending(true);
    setError("");
    requestId.current ||= crypto.randomUUID();
    const body = new FormData();
    const prompt=[question.trim(),styles[mode],mode===5?"":model.mentor.style].filter(Boolean).join("\n");
    body.set("question",prompt.length<=8000?prompt:question.trim());
    body.set("locale", lang);
    body.set("turn_count", thread.turn_count);
    body.set("request_id", requestId.current);
    if (attachment) body.set("attachment", attachment);
    try {
      const message = await api(path + "messages/", { method: "POST", body });
      if (!thread.turns.some((turn) => turn.id === message.id)) {
        const title = thread.title || (message.question.split("\n")[0] || message.attachment_name).slice(0, 100);
        const next = { ...thread, title, turn_count: thread.turn_count + 1, turns: [...thread.turns, message] };
        setLoaded({ key, data: next });
        setThreads((items) => [next, ...items.filter((item) => item.id !== next.id)]);
      }
      setQuestion("");
      selectFile(null);
    } catch (failure) {
      if (failure.status === 423) setError({notice:failure.message});
      else if (failure.data?.code === "chat_changed") {
        setError("chat.changed");
        requestId.current = null;
        api(path).then((data) => setLoaded({ key, data })).catch(() => {});
      } else if (failure.data?.attachment) setError("chat.badFile");
      else if (failure.data?.code === "study_not_configured") setError("study.notConfigured");
      else if (failure.status === 429) setError("practice.limit");
      else setError("chat.error");
    } finally {
      setPending(false);
    }
  }

  if (loading) return <p role="status">{t("common.loading")}</p>;
  if (!user) return <Navigate to="/login" replace />;

  return (
    <section className="mx-auto max-w-6xl space-y-5 ds-chat">
      <header className="ds-heading">
        <img src={lumiPortrait} width="56" height="56" alt=""/>
        <div><small>{t("chat.title")}</small><h1>{lang==="ru"?"Луми":"Lumi"}</h1></div>
        <Link to="/materials">{t("nav.materials")} ↗</Link>
      </header>
      {!threadId&&<MentorPanel key={user.username} model={model}/>}

      <div className="assistant-layout">
        <aside className="assistant-side">
          <button type="button" onClick={createChat} disabled={pending} className="gradient-btn w-full rounded-xl px-4 py-2 text-sm disabled:opacity-50">{t("chat.new")}</button>
          {threads.length > 0 && <nav aria-label={t("chat.history")} className="assistant-history">
            {threads.map((item) => (
              <Link key={item.id} to={"/assistant/" + item.id} aria-current={String(item.id) === threadId ? "page" : undefined}
                className="block truncate rounded-lg px-3 py-2 text-sm">{item.title || t("chat.new")}</Link>
            ))}
          </nav>}
        </aside>
        <div className="assistant-main">
          {!threadId && <div className="ds-start"><img src={lumiPortrait} alt=""/><p>{t("chat.start")}</p><button type="button" className="gradient-btn" disabled={pending} onClick={createChat}>{t("chat.new")} →</button></div>}
          {threadId && !thread && !error && <p role="status" className="p-6">{t("common.loading")}</p>}
          {thread && (
            <>
              <div className="assistant-messages" aria-live="polite">
                {thread.turns.map((turn) => (
                  <div key={turn.id} className="contents">
                    <article className="assistant-message assistant-user">
                      {turn.question && <p>{turn.question}</p>}
                      {turn.attachment_name && <small className="block font-semibold">{turn.attachment_name}</small>}
                    </article>
                    <article className="assistant-message assistant-reply">
                      <p className="ds-guide"><img src={lumiPortrait} width="30" height="30" alt=""/>{lang==="ru"?"Луми":"Lumi"}</p>
                      <p>{turn.answer}</p>
                      <Link className="underline text-sm" to="/materials" state={{source:turn.answer,owner:user.username}}>{t("nav.materials")} →</Link>
                    </article>
                  </div>
                ))}
                {!thread.turns.length && <p className="text-sm">{t("chat.start")}</p>}
                {pending && <p role="status" className="assistant-message assistant-reply">{t("chat.thinking")}</p>}
                <div ref={scrollTarget} />
              </div>
              <form onSubmit={send} className="assistant-compose min-w-0 grid-cols-1">
                <Tutor key={key} replace={selectFile} lang={lang} answer={thread.turns.at(-1)?.answer||""} attachment={attachment} pending={pending} mode={mode}
                  choose={v=>{requestId.current=null;choose(v)}}
                  dictate={text=>{requestId.current=null;setQuestion(q=>(q+" "+text).trim().slice(0,8000))}}/>
                <label className="sr-only" htmlFor="assistant-question">{t("chat.input")}</label>
                <textarea id="assistant-question" rows={3} maxLength={8000} value={question} disabled={pending}
                  placeholder={t("chat.input")} onChange={(event) => {
                    requestId.current = null;
                    setQuestion(event.target.value);
                  }} className="w-full rounded-xl border border-slate-300 p-3 text-sm dark:border-slate-700" />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <label className="choice-pill cursor-pointer focus-within:ring-2">
                      {t("chat.attach")}
                      <input ref={fileInput} type="file" accept={files} disabled={pending} className="sr-only"
                        onChange={(event) => selectFile(event.target.files[0])} />
                    </label>
                    {attachment && (
                      <button type="button" onClick={() => selectFile(null)} disabled={pending} className="min-w-0 max-w-56 truncate text-xs underline"
                        aria-label={t("chat.remove") + " " + attachment.name}>{attachment.name} ×</button>
                    )}
                  </div>
                  <button type="submit" disabled={pending || (!question.trim() && !attachment)}
                    className="gradient-btn rounded-xl px-4 py-2 text-sm disabled:opacity-50">{t("chat.send")}</button>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{t("chat.files")}</p>
              </form>
            </>
          )}
          {error && <p role="alert" className="p-3 text-sm text-rose-700 dark:text-rose-300">{error.notice || t(error)}</p>}
        </div>
      </div>
    </section>
  );
}
