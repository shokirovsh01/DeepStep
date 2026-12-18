import {useLumiSpeech} from "./useLumiSpeech";
import {mentors,useMentor} from "./useMentor";
import {useId, useRef, useState} from "react";
import {Link} from "react-router-dom";
import {api} from "../api/client";
import {useAuth} from "../context/useAuth";
import "./lumi.css";

export function Alien({mood,hue=0}){
  const id=useId();
  return <svg style={{filter:"hue-rotate("+hue+"deg)"}} className="lumi-art" viewBox="0 0 128 138" aria-hidden="true">
    <defs>
      <radialGradient id={id} cx=".36" cy=".2" r=".88">
        <stop stopColor="#edfff2"/><stop offset=".45" stopColor="#88f4d4"/><stop offset="1" stopColor="#298aa9"/>
      </radialGradient>
    </defs>
    <ellipse cx="64" cy="127" rx="30" ry="5" fill="#a3eaff" opacity=".18"/>
    <g className="lumi-float">
      <path d="M37 86Q64 68 91 86L86 111Q64 132 42 111Z" fill="#8897ea" stroke="#d2cbff" strokeWidth="3"/>
      <path d="M61 96L64 89L67 96L74 99L67 102L64 110L61 102L54 99Z" fill="#fff4a6"/>
      <g fill={"url(#"+id+")"}>
        <ellipse cx="35" cy="99" rx="9" ry="13" transform="rotate(22 35 99)"/>
        <ellipse className="lumi-hand" cx="95" cy="95" rx="9" ry="14"/>
        <g className="lumi-head">
          <path d="M64 31Q63 17 76 13" fill="none" stroke="#91f6e2" strokeWidth="4"/>
          <circle cx="77" cy="12" r="6" fill="#ffdc89"/>
          <path d="M22 56C18 12 108 10 106 56L119 48Q119 71 102 72C89 99 39 99 26 72Q10 69 9 48Z"/>
          <g className="lumi-eyes" fill="#101732">
            {[45,83].map(x=><g key={x}><ellipse cx={x} cy="57" rx="10" ry="14"/><circle cx={x-3} cy="52" r="3.8" fill="white"/></g>)}
          </g>
          <path className="lumi-mouth" d={mood==="win"?"M55 72Q64 86 73 72Z":mood==="think"?"M60 75Q65 71 69 74":"M58 73Q64 79 70 73"} fill={mood==="win"?"#17314d":"none"} stroke="#183954" strokeWidth="2.6" strokeLinecap="round"/>
          <path d="M32 71h8M88 71h8" stroke="#ffaaba" strokeWidth="5" strokeLinecap="round"/>
        </g>
      </g>
    </g>
  </svg>;
}

export default function Lumi({message,mood="idle",task,context}){
  const {user}=useAuth();
  const {mentor,settings}=useMentor();
  const key="lumi-hide:"+(user?.username||"guest");
  const [hidden,setHidden]=useState(()=>{try{return localStorage.getItem(key)==="1"}catch{return false}});
  const voice=useLumiSpeech(message,task,hidden);
  function toggle(){
    setHidden(!hidden);
    try{localStorage.setItem(key,hidden?"0":"1")}catch{/* session only */}
  }
  if(hidden)return <button className="lumi-show" type="button" onClick={toggle}>✦ Позвать · {mentor.name}</button>;
  return <aside className="lumi" data-mood={mood} data-speaking={!!voice.speaking} aria-label={"Наставник "+mentor.name}>
    <Alien hue={mentor.hue} key={mood} mood={mood}/>
    <div className="lumi-copy">
      <div className="lumi-top"><strong>{mentor.name} · наставник</strong><button onClick={toggle} type="button" aria-label="Скрыть наставника">×</button></div>
      <p aria-live="polite">{message}</p>
      {settings?.goal&&<small>Цель · {settings.goal}</small>}
      {settings?.note&&<details><summary>Напоминание</summary><p>{settings.note}</p></details>}
      {voice.controls}
      {task&&<Socrates key={task} task={task}/>}
      {task && user && <Explain mentor={mentor} key={user.username+task+context} task={task} context={context} voice={voice}/>}
    </div>
  </aside>;
}

function Explain({mentor,task,context,voice}){
  const [status,setStatus]=useState("");
  const thread=useRef(null);
  const request=useRef(null);
  const [answer,setAnswer]=useState("");
  const [threadId,setThreadId]=useState(null);
  async function ask(){
    if(status==="pending")return;
    setStatus("pending");
    try{
      request.current ||= crypto.randomUUID();
      thread.current ||= await api("/assistant/",{method:"POST"});
      const body=new FormData();
      body.set("question","Ты "+mentor.name+". "+mentor.style+" Дай короткую подсказку по шагам и задай один наводящий вопрос без готового ответа. Задача: "+task+"\nПрогресс: "+context);
      body.set("locale","ru");
      body.set("turn_count","0");
      body.set("request_id",request.current);
      const result=await api("/assistant/"+thread.current.id+"/messages/",{method:"POST",body});
      setThreadId(thread.current.id);
      setAnswer(result.answer);
      setStatus("done");
    }catch{setStatus("error")}
  }
  return <div className="lumi-ai" aria-live="polite">
    {status==="done"?<><p>{answer}</p>{voice.supported&&!voice.speaking&&<button type="button" onClick={()=>voice.play("ai",answer)}>Слушать разбор</button>} <Link to={"/assistant/"+threadId}>Продолжить в чате →</Link></>:
      <button type="button" disabled={status==="pending"} onClick={ask}>{status==="pending"?"Думаю…":status==="error"?"Не получилось. Повторить":"Объяснить с ИИ"}</button>}
  </div>;
}


function Socrates({task=""}){
  const [topic,subject]=useState(task);
  const [answers,record]=useState([]);
  const [draft,write]=useState("");
  const problem=topic.trim();
  const questions=[
    "Какой результат нужно получить? Сформулируй своими словами.",
    "Что уже известно и как это поможет получить «"+(answers[0]||"").slice(0,75)+"»?",
    /код|python|sql|цикл|функци/i.test(problem)?"Какой самый простой вход проверит твою идею? Что должно получиться?":
      /числ|равн|площад|процент|\d/.test(problem)?"Как связать известные величины? Запиши первое действие и объясни выбор.":
      "Какой пример подтверждает твою мысль? А какой мог бы её опровергнуть?",
    "Как проверить свой вывод другим способом? Где могла закрасться ошибка?"
  ];
  return <details className="mt-3 min-w-0">
    <summary className="cursor-pointer font-semibold">Метод Сократа · 4 вопроса</summary>
    <div className="mt-3 grid gap-2">
      {task?<p>{task}</p>:<input className="mentor-field" placeholder="Тема или задача" aria-label="Тема или задача" disabled={!!answers.length} value={topic} maxLength={500} onChange={e=>subject(e.target.value)}/>}
      {answers.map((a,i)=><div key={i} className="border-l-2 border-teal-300 pl-3"><small>{questions[i]}</small><p>{a}</p></div>)}
      {answers.length<4?<><strong>{questions[answers.length]}</strong>
        <textarea className="mentor-field" aria-label="Мой ответ" rows={2} maxLength={800} value={draft} onChange={e=>write(e.target.value)}/>
        <button className="choice-pill" type="button" disabled={!draft.trim()||!problem} onClick={()=>{record([...answers,draft.trim()]);write("")}}>Дальше</button></>:
        <strong>План готов. Сверь цель с выводом и проверь решение.</strong>}
      {!!answers.length&&<button type="button" className="choice-pill" onClick={()=>{record(answers.slice(0,-1));write(answers.at(-1))}}>На шаг назад</button>}
      <small>Ответы остаются на этой странице. Этот режим работает без ИИ.</small>
    </div>
  </details>;
}

export function MentorPanel({model}){
  const {data,settings,mentor,update}=model;
  const [feeling,feel]=useState("normal");
  const [consent,allow]=useState(null);
  const [busy,lock]=useState(false);
  const [notice,say]=useState("");
  const [version,reset]=useState(0);
  const p=data?.progress;
  const tired=feeling==="tired" || p?.rest;
  const mood=tired?"rest":feeling==="lost"?"think":feeling==="happy"||(p?.total&&!p.mistakes)?"win":"idle";
  const advice=tired?"Сделай паузу на 5 минут. Когда вернёшься, начни с одного вопроса.":
    feeling==="lost"?"Давай выделим один непонятный шаг. Начни с вопросов ниже.":
    !p?.total?"Пройди короткий тест, чтобы подобрать тему для повторения.":
    p.mistakes?"Повтори тему «"+p.topic+"». Ошибок в ней — "+p.topic_errors+" из "+p.topic_total+".":
    "В последних тестах всё верно! Попробуй задачу посложнее.";
  async function save(event,remove=false){
    event.preventDefault();
    lock(true);say("");
    try{
      if(remove){
        await api("/mentor/",{method:"DELETE"});
        update({...settings,memory_enabled:false,goal:"",note:""});
      }else{
        const f=new FormData(event.currentTarget);
        const body={mentor:f.get("mentor"),memory_enabled:f.has("consent"),goal:f.get("goal"),note:f.get("note")};
        update(await api("/mentor/",{method:"POST",body}));
      }
      allow(null);reset(v=>v+1);say(remove?"Память удалена":"Настройки сохранены");
    }catch{say("Не удалось сохранить изменения. Проверь соединение.")}
    finally{lock(false)}
  }
  return <section className="lumi mentor-panel" data-mood={mood}>
    <Alien mood={mood} hue={mentor.hue}/>
    <div className="lumi-copy space-y-3">
      <strong>{mentor.name} · {mentor.label}</strong>
      <div className="flex flex-wrap gap-2">{[["normal","В норме"],["happy","Получается!"],["lost","Запутался"],["tired","Устал"]].map(([key,label])=>
        <button key={key} className="mentor-chip" aria-pressed={feeling===key} onClick={()=>feel(key)}>{label}</button>)}</div>
      {p&&<small>За 45 минут · {p.recent} ответов в последних 100 тестах</small>}
      <p role="status">{p||feeling!=="normal"?advice:data?.error?"Статистика недоступна. Можно заниматься по вопросам ниже.":"Загружаю прогресс…"}</p>
      {p?.mistakes>0&&<Link className="underline" to="/statistics">К карте ошибок →</Link>}
      {settings?.goal&&<p>Цель · {settings.goal}</p>}
      {settings?.note&&<p>Напоминание · {settings.note}</p>}
      {settings&&<details>
        <summary className="cursor-pointer font-semibold">Наставник и память</summary>
        <form key={version} onSubmit={save} className="mt-3 grid gap-3">
          <select name="mentor" className="mentor-field" aria-label="Наставник" defaultValue={settings.mentor}>
            {Object.entries(mentors).map(([key,m])=><option key={key} value={key}>{m.name} · {m.label}</option>)}
          </select>
          <label><input name="consent" type="checkbox" checked={consent??settings.memory_enabled} onChange={e=>allow(e.target.checked)}/> Разрешаю хранить цель и заметку в моём профиле</label>
          <small>Без согласия сохранится только выбор наставника. Снятие галочки и сохранение удалит записи. Они не отправляются ИИ или группе.</small>
          <input disabled={!(consent??settings.memory_enabled)} name="goal" className="mentor-field" aria-label="Моя цель" placeholder="Моя цель" defaultValue={settings.goal} maxLength={160}/>
          <textarea disabled={!(consent??settings.memory_enabled)} name="note" className="mentor-field" aria-label="Заметка наставнику" placeholder="О чём мне напомнить?" defaultValue={settings.note} maxLength={500}/>
          <div className="flex flex-wrap gap-2"><button disabled={busy} className="mentor-chip">Сохранить</button>
          {settings.memory_enabled&&<button className="mentor-chip" disabled={busy} type="button" onClick={e=>save(e,true)}>Удалить память</button>}</div>
        </form>
      </details>}
      <small role="status">{notice}</small>
      <Socrates/>
    </div>
  </section>;
}

export function GroupMentor({endpoint,groupId}){
  const [topic,type]=useState("");
  const [index,pick]=useState(0);
  const [status,say]=useState("");
  const pending=useRef(null);
  const [quiz,setQuiz]=useState(null);
  const [step,reveal]=useState(false);
  async function random(){
    say("loading");
    try{
      const q=await api("/mentor/group/"+groupId+"/");
      setQuiz(q);reveal(false);say("");
    }catch{say("Не удалось подобрать вопрос. Попробуй позже.")}
  }
  const prompt=["Как объяснить это новичку? Приведите по одному примеру.","Предложите решение по шагам. Кто проверит каждый шаг?","Что было самым трудным? Поделитесь одним выводом."][index];
  const body=quiz?(step?"✦ Луми · Разбор: "+quiz.options[quiz.correct]+"\n"+quiz.explanation:
    "✦ Луми · "+quiz.topic+"\n"+quiz.prompt+"\n"+quiz.options.map((v,i)=>(i+1)+". "+v).join("\n")):
    "✦ Луми · "+topic.trim()+"\n"+prompt;
  async function post(){
    if(status==="sending")return;
    if(pending.current?.body!==body)pending.current={body:body.slice(0,2000),request_id:crypto.randomUUID()};
    say("sending");
    try{
      await api(endpoint,{method:"POST",body:pending.current});
      pending.current=null;type("");say("Отправлено в чат");
    }catch{say("Не удалось отправить вопрос. Проверь подключение.")}
  }
  return <details className="glass-panel rounded-2xl p-4">
    <summary className="cursor-pointer font-bold">✦ Луми · обсудить тему в группе</summary>
    <div className="mt-3 grid gap-3">
      <div className="flex flex-wrap gap-2">
        <button className="choice-pill" disabled={status==="loading"||status==="sending"} onClick={random}>Вопрос из банка</button>
        {quiz&&<button className="choice-pill" disabled={status==="sending"} onClick={()=>{setQuiz(null);say("")}}>Своя тема</button>}
      </div>
      {quiz?<><p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{body.slice(0,2000)}</p>
        <button className="choice-pill" disabled={status==="sending"} onClick={()=>{reveal(!step);say("")}}>{step?"К вопросу":"Показать разбор мне"}</button>
      </>:<>
      <input className="mentor-field" placeholder="Тема встречи" aria-label="Тема встречи" maxLength={180} value={topic} disabled={status==="sending"} onChange={e=>{type(e.target.value);say("")}}/>
      <select className="mentor-field" aria-label="Формат обсуждения" value={index} disabled={status==="sending"} onChange={e=>pick(Number(e.target.value))}>
        <option value="0">Объяснение</option><option value="1">Задача</option><option value="2">Итоги встречи</option>
      </select>
      <p>{prompt}</p></>}
      <button className="choice-pill" disabled={(!quiz&&!topic.trim())||status==="sending"||status==="loading"} onClick={post}>Отправить в чат от моего имени</button>
      <small role="status">{status==="sending"?"Отправка…":status}</small>
    </div>
  </details>;
}
