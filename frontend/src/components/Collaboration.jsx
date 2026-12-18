import {useCallback,useEffect,useState,useRef} from "react";
import {Link} from "react-router-dom";
import CodeInput from "../pages/CodeInput";
import {usePair} from "./usePair";
import {api} from "../api/client";

const panel="glass-panel min-w-0 rounded-2xl p-4 my-4 space-y-3 [overflow-wrap:anywhere]";
const field="block w-full min-w-0 rounded-xl border border-indigo-400/40 bg-transparent p-3";
const pill="choice-pill";
const row="flex flex-wrap gap-2 items-center";

export function Partners(){
  const [open,toggle]=useState(false);
  const [data,set]=useState(null);
  const [query,search]=useState("");
  const [offset,page]=useState(0);
  const [version,reload]=useState(0);
  const [notice,say]=useState("");
  useEffect(()=>{
    if(!open)return;
    const c=new AbortController();
    api("/partners/?"+new URLSearchParams({q:query,offset}),{signal:c.signal})
      .then(r=>{if(!c.signal.aborted)set(r)})
      .catch(()=>{if(!c.signal.aborted)say("Не удалось получить список.")});
    return ()=>c.abort();
  },[open,query,offset,version]);
  async function save(e){
    e.preventDefault();
    const form=new FormData(e.currentTarget);
    try{
      await api("/partners/",{method:"POST",body:{learn:form.get("learn"),teach:form.get("teach"),visible:form.has("visible")}});
      say(form.has("visible")?"Анкета опубликована":"Анкета скрыта");reload(v=>v+1);
    }catch{say("Не удалось сохранить анкету. Проверь темы и подключение.")}
  }
  return <details open={open} className={panel} onToggle={e=>toggle(e.currentTarget.open)}>
    <summary className="cursor-pointer text-lg font-bold">✦ Найти напарника</summary>
    <p>Перечисли темы через запятую. Сначала покажем тех, с кем вы можете учить друг друга.</p>
    <p role="status">{notice}</p>
    {data && <>
      <form onSubmit={save}>
        <input name="learn" placeholder="Хочу изучить" aria-label="Хочу изучить" required maxLength={160} defaultValue={data.mine?.learn}/>
        <input name="teach" placeholder="Могу объяснить" aria-label="Могу объяснить" maxLength={160} defaultValue={data.mine?.teach}/>
        <label><input type="checkbox" name="visible" defaultChecked={data.mine?.visible}/> Показать логин и темы пользователям DeepStep</label>
        <button>Сохранить анкету</button>
      </form>
      <form onSubmit={e=>{e.preventDefault();page(0);search(e.currentTarget.elements.q.value)}}>
        <input type="search" name="q" placeholder="Тема или логин" aria-label="Тема или логин"/>
        <button>Найти</button>
      </form>
      {!data.rows.length && <p>Пока нет подходящих анкет.</p>}
      {data.rows.map(r=><article key={r.username}>
        <div className="min-w-0 flex-1"><strong>{r.username} {r.mutual && " · Взаимный интерес"}</strong>
          <p>Изучает · {r.learn}</p>{r.teach && <p>Поможет · {r.teach}</p>}</div>
        {r.room?<Link to={"/friends/"+r.room}>Заниматься вместе →</Link>:r.pending?"Заявка в друзья":<button onClick={async()=>{
          try{await api("/friends/",{method:"POST",body:{action:"send",username:r.username}});reload(v=>v+1);say("Заявка отправлена")}
          catch{say("Не удалось отправить заявку. Проверь список друзей.")}
        }}>Добавить в друзья</button>}
      </article>)}
      {offset>0&&<button onClick={()=>page(offset-20)}>Назад</button>}
      {data.more&&<button onClick={()=>page(offset+20)}>Далее</button>}
    </>}
  </details>;
}

function Editor({section,doc,change,hidden,cursor}){
  const [auto,enable]=useState(section!=="notes");
  const [draft,edit]=useState(null);
  const [busy,lock]=useState(false);
  const [error,say]=useState("");
  const [output,show]=useState("");
  useEffect(()=>show(""),[doc?.text]);
  const [running,run]=useState(false);
  const code=section!=="notes";
  const Input=code?CodeInput:"textarea";
  const js=section==="javascript";
  const revision=doc?.revision||0;
  const conflict=!busy && draft && draft.revision!==revision;
  useEffect(()=>{
    if(!conflict)return;
    const theirs=doc?.text??"";
    if(draft.text===theirs){edit(null);say("");return}
    const base=draft.base.split("\n"),mine=draft.text.split("\n"),other=theirs.split("\n");
    if(base.length!==mine.length||base.length!==other.length)return;
    if(base.some((line,i)=>mine[i]!==line&&other[i]!==line&&mine[i]!==other[i]))return;
    const text=base.map((line,i)=>mine[i]===line?other[i]:mine[i]).join("\n");
    if(text.length<=24000){edit({text,base:theirs,revision});say("")}
  },[conflict,draft,doc,revision]);
  const value=draft?.text??doc?.text??"";
  const save=useCallback(async ()=>{
    lock(true);say("");
    try{
      const updated=await change({section,text:draft.text,revision:draft.revision});
      edit(current=>current===draft?null:current && {...current,base:draft.text,revision:updated[section].revision});
    }
    catch(e){say(e.status===409?"Напарник тоже внёс изменения.":"Не сохранено. Попробуй ещё раз.")}
    finally{lock(false)}
  },[change,section,draft]);
  useEffect(()=>{
    if(!draft)return;
    const protect=e=>{e.preventDefault();e.returnValue=true};
    window.addEventListener("beforeunload",protect);
    const timer=auto&&!busy&&!conflict&&!error?setTimeout(save,code?260:1000):null;
    return ()=>{clearTimeout(timer);window.removeEventListener("beforeunload",protect)};
  },[auto,busy,conflict,error,draft,save,code]);
  async function execute(){
    run(true);
    try{
      let result;
      if(js){
        const {runBrowserWorker}=await import("../sandbox/browserWorker");
        const worker=await import("../sandbox/javascriptWorker.js?raw");
        result=await runBrowserWorker("JavaScript runtime",worker.default,{code:value});
      }else{
        const {runBrowserPython}=await import("../sandbox/pythonBrowser");
        result=await runBrowserPython(value);
      }
      show(result.status==="unavailable"?"Запуск недоступен в этом браузере.":[result.stdout,result.stderr].filter(Boolean).join("\n")||"Нет вывода");
    }catch{show("Не удалось запустить код в браузере.")}
    finally{run(false)}
  }
  return <div hidden={hidden}>
    <small>{busy?"Сохранение…":doc?"Версия "+revision+" · "+doc.author:"Новый документ"} {draft && " · Есть несохранённые изменения"}</small>
    <Input {...(code?{lang:js?"javascript":"python",onSelect:e=>cursor(e.currentTarget)}:{})} className={field+(code?" font-mono bg-slate-950 text-white":"")} rows={9} value={value}
      maxLength={24000} spellCheck={!code} aria-label={code?"Общий код":"Общий конспект"}
      onChange={e=>{say("");if(code)cursor(e.target);edit({text:e.target.value,base:draft?.base??doc?.text??"",revision:draft?.revision??revision});show("")}}/>
    {conflict&&<aside className="my-3 rounded-xl border border-amber-400 p-3">
      <strong>Новая версия напарника</strong>
      <pre className="whitespace-pre-wrap max-h-48 overflow-auto">{doc?.text}</pre>
      <div className={row}>
        <button className={pill} onClick={()=>{edit(null);say("")}}>Принять вместо моей</button>
        <button className={pill} onClick={()=>{edit({...draft,base:doc.text,revision});say("")}}>Оставить мой черновик</button>
      </div>
    </aside>}
    <div className={row}>
      <button className={pill} disabled={!draft||busy||!!conflict} onClick={save}>Сохранить для двоих</button>
      <label className="flex items-center gap-2"><input type="checkbox" checked={auto} onChange={e=>enable(e.target.checked)}/> Автосохранение</label>
      {code&&<button className={pill} disabled={running||!value.trim()} onClick={execute}>{running?"Запуск…":js?"▷ Запустить JavaScript":"▷ Запустить Python"}</button>}
    </div>
    {error&&<p role="alert">{error}</p>}
    {output&&<pre className="whitespace-pre-wrap max-h-48 overflow-auto">{output}</pre>}
  </div>;
}

export function Workspace({room,username,studio=false}){
  const path="/workspace/"+room+"/";
  const [open,toggle]=useState(studio);
  const [tab,select]=useState(studio?"code":"notes");
  const refresh=useRef(null);
  const {live,peer,cursor}=usePair(room,open,tab,refresh);
  const [docs,set]=useState(null);
  const [error,say]=useState("");
  const [goal,type]=useState("");
  function merge(data){
    set(old=>{
      const next={...old};
      for(const [key,value] of Object.entries(data.docs)){
        if(!next[key]||next[key].revision<value.revision)next[key]=value;
      }
      return next;
    });
  }
  useEffect(()=>{
    if(!open)return;
    const c=new AbortController();
    let timer;
    async function sync(){
      clearTimeout(timer);
      try{
        const data=await api(path,{signal:c.signal});
        if(c.signal.aborted)return;
        merge(data);say("");
      }catch(e){
        if(c.signal.aborted)return;
        if([403,404].includes(e.status)){set(null);say("Нет доступа к рабочей области.");return}
        say("Связь прервалась. Пробуем снова…");
      }
      clearTimeout(timer);timer=setTimeout(sync,live?15000:2500);
    }
    refresh.current=sync;sync();
    return ()=>{refresh.current=null;c.abort();clearTimeout(timer)};
  },[open,path,live]);
  const change=useCallback(async body=>{
    try{
      const response=await api(path,{method:"POST",body});
      merge(response);
      return response.docs;
    }
    catch(e){if(e.status===409&&e.data?.docs)merge(e.data);throw e}
  },[path]);
  const m=docs?.mentor;
  async function mentor(action){
    try{await change({section:"mentor",revision:m?.revision||0,action,text:goal});type("")}
    catch{say("Проверь состояние приглашения и попробуй снова.")}
  }
  return <details open={open} className={panel} onToggle={e=>toggle(e.currentTarget.open)}>
    <summary className="cursor-pointer font-bold">✦ Заниматься вместе · общий редактор</summary>
    <div className={row}><span className="text-sm">{live?"● В реальном времени":"○ Синхронизация по таймеру"}</span>
      {peer&&<span className="rounded-xl bg-teal-400/15 px-3 py-1 text-sm">Напарник · {({code:"Python",javascript:"JavaScript",notes:"Конспект",mentor:"Наставничество"})[peer.section]} {peer.line>0?"· строка "+peer.line:""}</span>}</div>
    {error&&<p role="status">{error}</p>}
    {docs&&<>
      <div className={row}>{[["notes","Конспект"],["code","Python"],["javascript","JavaScript"],["mentor","Наставничество"]].map(([key,title])=>
        <button key={key} className={pill+" aria-pressed:ring-2"} aria-pressed={key===tab} onClick={()=>select(key)}>{title}</button>)}</div>
      {["notes","code","javascript"].map(key=><Editor cursor={cursor} key={key} hidden={key!==tab} section={key} doc={docs[key]} change={change}/>)}
      {tab==="mentor"&&(!m||m.state==="idle"?<>
        <input className={field} placeholder="Чему вы научите друг друга?" aria-label="Цель наставничества" value={goal} maxLength={300} onChange={e=>type(e.target.value)}/>
        <button className={pill} disabled={!goal.trim()} onClick={()=>mentor("invite")}>Предложить наставничество</button>
      </>:<>
        <p>{m.state==="active"?"Занимаетесь вместе":"Предложение от "+m.author} · {m.text}</p>
        <div className={row}>
          {m.state==="pending"&&m.author!==username&&<button className={pill} onClick={()=>mentor("accept")}>Принять</button>}
          <button className={pill} onClick={()=>mentor("end")}>{m.state==="active"?"Завершить":"Отменить"}</button>
        </div>
      </>)}
    </>}
  </details>;
}
