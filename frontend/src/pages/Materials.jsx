import {useEffect,useRef,useState} from "react";
import {Link,Navigate,useLocation} from "react-router-dom";
import {api} from "../api/client";
import {useAuth} from "../context/useAuth";
import {useI18n} from "../context/useI18n";
import {inVoiceRoom} from "../components/radioEngine";
import {useLumiSpeech} from "./useLumiSpeech";
import {exportSlides,download} from "./materialExport";
import {Ink,Video,MapView} from "./materialTools";
import "./materials.css";

const tools=[
  ["steps","01","Доска"],["slides","02","Слайды"],["video","03","Видео"],["map","04","Карта"],
  ["notes","05","Конспект"],["grammar","06","Перевод"],["formula","07","Формулы"],["voice","08","Диалог"]
];
const prompts={
  steps:"Разбери задачу по шагам. Одна строка на шаг. Закончи проверкой результата.",
  slides:"Составь учебную презентацию из 5 тезисов. Каждый слайд с новой строки, не более 140 символов на слайд.",
  video:"Напиши сценарий учебного видео из 6 коротких кадров, до 65 символов на строку. Только текст кадров.",
  map:"Построй интеллект-карту. Каждая строка в формате «Ветвь: понятие, понятие».",
  notes:"Проверь конспект. Отдельно перечисли фактические ошибки с цитатой и исправлением, пробелы и три вопроса для самопроверки. Укажи, что не можешь проверить.",
  grammar:"Исправь грамматику исходника. Покажи исправленный текст и объясни ошибки. Затем переведи на язык: ",
  formula:"Распознай рукописную формулу. Сначала перепиши её текстом. При сомнениях в символах спроси уточнение. Иначе реши по шагам и проверь подстановкой.",
  voice:"Ответь кратко и разговорно, без разметки. Если требуется, задай уточняющий вопрос."
};
const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;

function VoiceTurn({lang,submit,pending,stop}){
  const ref=useRef(null);
  const [recording,set]=useState(false);
  const [error,warn]=useState("");
  function cancel(){
    const r=ref.current;
    ref.current=null;
    if(r){r.onend=r.onerror=r.onresult=null;r.abort()}
    set(false);
  }
  useEffect(()=>{
    const hide=()=>{if(document.hidden)cancel()};
    document.addEventListener("visibilitychange",hide);
    window.addEventListener("pagehide",cancel);
    window.addEventListener("deepstep:voice-start",cancel);
    return ()=>{
      document.removeEventListener("visibilitychange",hide);
      window.removeEventListener("pagehide",cancel);
      window.removeEventListener("deepstep:voice-start",cancel);
      cancel();
    };
  },[]);
  function start(){
    if(inVoiceRoom())return warn("Сначала выйди из голосовой комнаты.");
    stop();warn("");
    try{
      const r=new Recognition();
      ref.current=r;r.lang=({ru:"ru-RU",en:"en-US",tg:"tg-TJ"})[lang]||"ru-RU";
      r.onresult=e=>{
        const text=e.results[0][0].transcript.trim();
        cancel();
        if(text)submit(text);
      };
      r.onerror=()=>{cancel();warn("Не удалось услышать вопрос. Проверь микрофон и разрешения.")};
      r.onend=()=>{ref.current=null;set(false)};
      r.start();set(true);
    }catch{cancel();warn("Не удалось включить микрофон.")}
  }
  return <div className="space-y-2">
    <p>Одна реплика за нажатие. Браузер распознаёт речь, текст сразу уходит в ИИ-чат. Ответ озвучивается, если доступен синтез речи.</p>
    {Recognition?<button disabled={pending} onClick={recording?cancel:start}>{recording?"Отменить запись":"Говорить и отправить"}</button>:<small>Диктовка недоступна. Введи вопрос текстом.</small>}
    {error&&<p role="alert">{error}</p>}
  </div>;
}

function Deck({title,slides,board}){
  const [index,go]=useState(0);
  const i=Math.min(index,slides.length-1);
  return <div className="space-y-3">
    <article className="lesson-frame">
      <small>{title} · {i+1} / {slides.length}</small>
      <h2>{slides[i]}</h2>
      <progress max={slides.length} value={i+1}/>
    </article>
    <div className="flex flex-wrap gap-2">
      <button disabled={!i} onClick={()=>go(i-1)}>← Назад</button>
      <button disabled={i===slides.length-1} onClick={()=>go(i+1)}>Далее →</button>
      <button onClick={()=>exportSlides(title,slides)}>Скачать слайды · HTML</button>
    </div>
    {board&&<><p>Поле для вычислений. Скачай рисунок перед сменой режима.</p><Ink/></>}
  </div>;
}

function Studio({initial}){
  const {lang}=useI18n();
  const [mode,pick]=useState("steps");
  const [material,edit]=useState(initial);
  const [utterance,dictate]=useState("");
  const source=mode==="voice"?utterance:material;
  const write=mode==="voice"?dictate:edit;
  const [name,title]=useState("");
  const [language,target]=useState("английский");
  const [result,receive]=useState(null);
  const [pending,lock]=useState(false);
  const [error,say]=useState("");
  const [lastSpeech,spoken]=useState("");
  const voice=useLumiSpeech(lastSpeech,null,!lastSpeech);
  const chat=useRef(null);
  const request=useRef(null);
  const active=useRef(true);
  useEffect(()=>{active.current=true;return ()=>{active.current=false}},[]);
  const lines=source.split(/\n+/).map(s=>s.trim()).filter(Boolean);
  const slides=lines.flatMap(line=>line.match(/.{1,140}(?:\s+|$)|.{1,140}/gu)||[line]);
  const heading=name.trim()||"DeepStep";
  const generated=["steps","slides","video","map"].includes(mode);
  async function ask(text,file){
    if(pending||(!text&&!file))return;
    voice.stop();lock(true);say("");
    const question=prompts[mode]+(mode==="grammar"?language:"")+"\n"+text;
    const retry=request.current;
    if(!retry||retry.question!==question||file)request.current={question,id:crypto.randomUUID()};
    try{
      if(!chat.current||(!retry&&mode!=="voice")||chat.current.mode!==mode){
        const created=await api("/assistant/",{method:"POST"});
        chat.current={id:created.id,count:created.turn_count||0,mode};
      }
      if(!active.current)return;
      const data=new FormData();
      data.set("request_id",request.current.id);data.set("locale",lang);
      data.set("turn_count",chat.current.count);data.set("question",question);
      if(file)data.set("attachment",file);
      const message=await api("/assistant/"+chat.current.id+"/messages/",{method:"POST",body:data});
      if(!active.current)return;
      chat.current.count++;request.current=null;
      receive({answer:message.answer,id:chat.current.id,question:text});
      if(mode==="voice"){
        spoken(message.answer);
        if(!document.hidden)voice.play("answer",message.answer);
        write("");
      }
    }catch(e){
      if(e.data?.code==="chat_changed"){chat.current=null;request.current=null}
      say(e.status===429?"Достигнут лимит запросов. Повтори позже.":e.data?.code==="chat_changed"?"Чат изменился. Повтори запрос.":"ИИ недоступен. Исходный текст остался в редакторе.");
    }finally{lock(false)}
  }
  return <section className="studio">
    <header><Link to="/study-tools">← Учебные инструменты</Link>
      <h1>Мастерская материалов</h1>
      <p>Одна строка — один шаг, слайд или ветвь карты.</p>
    </header>
    <nav aria-label="Формат материала">{tools.map(([id,n,label])=><button key={id} disabled={pending} aria-pressed={mode===id} onClick={()=>{
      if(mode===id)return;
      voice.stop();spoken("");pick(id);receive(null);say("");request.current=null;chat.current=null;
    }}><small>{n}</small> {label}</button>)}</nav>
    <div className="studio-grid">
      <div className="studio-pane space-y-3">
        {mode==="formula"?<><h2>Напиши формулу пальцем или мышью</h2><Ink save={file=>ask("",file)} disabled={pending}/></>:<>
          {generated&&<input value={name} onChange={e=>title(e.target.value)} placeholder="Заголовок" aria-label="Заголовок" maxLength={70}/>}
          {mode==="grammar"&&<label>Язык перевода<input value={language} onChange={e=>target(e.target.value)} maxLength={60}/></label>}
          {mode==="voice"&&<VoiceTurn lang={lang} pending={pending} submit={text=>{write(text);ask(text)}} stop={voice.stop}/>}
          <textarea value={source} rows={mode==="voice"?3:9} aria-label="Материал" disabled={pending}
            onChange={e=>write(e.target.value)} placeholder={mode==="map"?"Планеты: Земля, Марс\nЗвёзды: Солнце":"Введи тему, задачу или конспект…"}/>
          <div className="flex flex-wrap gap-2">
            <button disabled={!source.trim()} onClick={()=>download(new Blob([source],{type:"text/plain;charset=utf-8"}),"deepstep.txt")}>Скачать текст</button>
            <button disabled={pending||!source.trim()||source.length>7400||(mode==="grammar"&&!language.trim())} onClick={()=>ask(source.trim())}>
              {generated?"Создать с ИИ":mode==="notes"?"Проверить с ИИ":mode==="grammar"?"Исправить и перевести":"Отправить вопрос"}
            </button>
          </div>
          {source.length>7400&&<small>Для ИИ сократи текст до 7400 символов.</small>}
        </>}
        <small>Каждая отправка в ИИ расходует квоту и сохраняется в истории чатов. Редактирование и экспорт выполняются на устройстве.</small>
        {pending&&<p role="status">Луми готовит ответ…</p>}
        {error&&<p role="alert">{error}</p>}
        {lastSpeech&&voice.controls}
      </div>
      <div className="studio-pane space-y-4">
        {result&&<article className="space-y-3">
          <Link to={"/assistant/"+result.id}>Открыть чат →</Link>
          {mode==="voice"&&<p>{result.question}</p>}
          <p className="whitespace-pre-wrap">{result.answer}</p>
          <div className="flex flex-wrap gap-2">
            <button onClick={()=>download(new Blob([result.answer],{type:"text/plain;charset=utf-8"}),"answer.txt")}>Скачать ответ</button>
            <button onClick={()=>{edit(result.answer);receive(null);if(!generated)pick("steps");voice.stop();spoken("")}}>Заменить текст ответом</button>
          </div>
        </article>}
        {generated && (!lines.length?<p>Здесь появится результат. Введи текст слева или выбери пример.</p>:
          mode==="map"?<MapView title={heading} lines={lines}/>:
          mode==="video"?<Video key={JSON.stringify([heading,slides])} title={heading} slides={slides}/>:
          <Deck key={mode} title={heading} slides={slides} board={mode==="steps"}/>)}
        {generated&&!lines.length&&<button onClick={()=>{title("Линейное уравнение");write("Решим уравнение: 2x + 4 = 10\nВычитаем 4: 2x = 6\nДелим на 2: x = 3\nПроверка: 2 × 3 + 4 = 10")}}>Загрузить пример</button>}
        {!generated&&!result&&<p>{prompts[mode]}{mode==="grammar"&&language}</p>}
      </div>
    </div>
  </section>;
}

export default function Materials(){
  const {user,loading}=useAuth();
  const {state}=useLocation();
  if(loading)return null;
  if(!user)return <Navigate to="/login" replace/>;
  return <Studio key={user.username} initial={state?.owner===user.username?state.source:""}/>;
}
