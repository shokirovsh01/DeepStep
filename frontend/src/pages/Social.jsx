import {useEffect,useRef,useState} from "react";
import {Link,Navigate,useSearchParams} from "react-router-dom";
import {useAuth} from "../context/useAuth";
import {api} from "../api/client";
import "./social.css";

const kinds={post:"Пост",club:"Клуб",research:"Исследование",teacher:"Страница преподавателя",poll:"Опрос",team:"Поиск команды",event:"Мероприятие",watch:"Кинозал"};
const labels={club:"Вступить",research:"Стать соавтором",team:"Войти в команду",event:"Записаться"};
const endpoint="/social/";
const send=body=>api(endpoint,{method:"POST",body});
function Cinema({topic}){
 const ref=useRef(null),pending=useRef(Promise.resolve());
 const [enabled,enable]=useState(topic.mine),[notice,say]=useState("");
 const [file,select]=useState("");
 useEffect(()=>()=>{if(file)URL.revokeObjectURL(file)},[file]);
 function publish(){
  const v=ref.current;
  if(!topic.mine||!v||!Number.isFinite(v.currentTime))return;
  const body={op:"sync",id:topic.id,playing:!v.paused,position:v.currentTime};
  pending.current=pending.current.then(()=>send(body)).then(()=>say("Позиция передана")).catch(()=>say("Нет связи"));
 }
 useEffect(()=>{
  if(topic.mine||!enabled)return;
  let busy=false;
  const c=new AbortController();
  async function sync(){
   if(busy)return;
   busy=true;
   try{
    const s=await api(endpoint+"?sync=1&id="+topic.id,{signal:c.signal});
    const v=ref.current;
    if(c.signal.aborted||!v||!v.readyState)return;
    if(Math.abs(v.currentTime-s.position)>.8)v.currentTime=Math.min(s.position,v.duration);
    if(s.playing&&s.position<v.duration){if(v.paused)await v.play()}else v.pause();
    say("Синхронизация включена");
   }catch(e){
    if(!c.signal.aborted){say(e.name==="NotAllowedError"?"Включи воспроизведение в плеере.":"Нет связи с ведущим");if(e.status===404)enable(false)}
   }finally{busy=false}
  }
  sync();const timer=setInterval(sync,1600);
  return ()=>{clearInterval(timer);c.abort()};
 },[topic.id,topic.mine,enabled,file]);
 return <div>
 <p>По умолчанию открыт ролик DeepStep. Для своего урока каждый выбирает одинаковый видеофайл на устройстве. Ведущий управляет паузой и перемоткой.</p>
 <input type="file" accept="video/*" aria-label="Видео на устройстве" onChange={e=>select(e.target.files[0]?URL.createObjectURL(e.target.files[0]):"")}/>
 <video playsInline controls ref={ref} src={file||"/videos/deepstep-overview.mp4"} onPlay={publish} onPause={publish} onSeeked={publish}/>
 {topic.mine?<button onClick={publish}>Передать позицию</button>:<button onClick={()=>enable(!enabled)}>{enabled?"Отключить синхронизацию":"Смотреть вместе"}</button>}
 <small>{notice}</small></div>;
}

function Composer({data,group,act,busy}){
 const [kind,pick]=useState(group?"poll":"post");
 return <form onSubmit={async e=>{
 e.preventDefault();
 const form=e.currentTarget,body=Object.fromEntries(new FormData(form));
 if(body.options)body.options=body.options.split("\n").map(x=>x.trim()).filter(Boolean);
 if(body.starts)body.starts=new Date(body.starts).toISOString();
 if(await act({op:"create",...body,group:body.group||null}))form.reset();
 }}>
 <label>Формат<select name="kind" value={kind} onChange={e=>pick(e.target.value)}>{Object.entries(kinds).map(([k,s])=><option key={k} value={k} disabled={(k==="teacher"&&!data.teacher)||(k==="poll"&&!data.groups.length)}>{s}</option>)}</select></label>
 <label>Кто увидит<select name="group" defaultValue={group} required={kind==="poll"}>
 <option value="">{kind==="poll"?"Выбери группу":"Все пользователи DeepStep"}</option>
 {data.groups.map(g=><option key={g.id} value={g.id}>{g.title}</option>)}</select></label>
 <input name="title" required maxLength={100} placeholder="Заголовок" aria-label="Заголовок"/>
 <textarea name="text" rows={4} required maxLength={2000} aria-label="Описание" placeholder={kind==="team"?"Что создаём и кого ищем?":kind==="teacher"?"Предметы, опыт, расписание консультаций":"Текст или описание"}/>
 {kind==="poll"&&<textarea name="options" required placeholder="От 2 до 6 разных вариантов, каждый с новой строки" aria-label="Варианты"/>}
 {kind==="event"&&<label>Начало по местному времени<input type="datetime-local" required name="starts"/></label>}
 <button disabled={busy}>Опубликовать</button></form>;
}

function Feed({username}){
 const [params,navigate]=useSearchParams(),id=params.get("id"),group=params.get("group")||"";
 const [data,set]=useState(null),[detail,view]=useState(null),[busy,lock]=useState(false),[notice,say]=useState(""),[compose,edit]=useState(false);
 const [rev,reload]=useState(0);
 const query=new URLSearchParams(params);query.delete("id");
 const filter=query.toString(),page=Number(query.get("page"))||0;
 const update=(key,value)=>{
  if(key!=="page"&&key!=="id")query.delete("page");
  if(value)query.set(key,value);else query.delete(key);
  say("");edit(false);navigate(query);
 };
 useEffect(()=>{
  const c=new AbortController();
  api(endpoint+"?"+filter,{signal:c.signal}).then(d=>{if(!c.signal.aborted)set(d)}).catch(()=>{if(!c.signal.aborted)say("Не удалось загрузить ленту.")});
  return ()=>c.abort();
 },[filter,rev]);
 useEffect(()=>{
  if(!id||busy)return;
  const c=new AbortController();
  async function load(){
   try{
    const d=await api(endpoint+"?id="+encodeURIComponent(id),{signal:c.signal});
    if(!c.signal.aborted)view(d);
   }catch{if(!c.signal.aborted){view(null);say("Публикация недоступна.")}}
  }
  load();const timer=setInterval(()=>{if(!document.hidden)load()},12000);
  return ()=>{c.abort();clearInterval(timer)};
 },[id,busy]);
 async function act(body){
  if(busy)return false;
  lock(true);say("");
  try{
   const result=await send(body);
   if(body.op==="create"){edit(false);update("id",result.id)}
   else if(body.op==="delete"){view(null);update("id",null)}
   else if(result.kind)view(result);
   reload(n=>n+1);return true;
  }catch(e){say(e.status===400?"Проверь поля, варианты или дату события.":"Действие недоступно. Проверь доступ и подключение.");return false}
  finally{lock(false)}
 }
 const t=detail&&String(detail.id)===id?detail:null;
 function author(row){
  const following=data?.following.includes(row.author);
  return <div className="by22"><Link to={"/profiles/"+encodeURIComponent(row.author)}>@{row.author}</Link>
  {row.author!==username&&<button disabled={busy} onClick={()=>act({op:following?"unfollow":"follow",name:row.author})}>{following?"Отписаться":"Подписаться"}</button>}
  <small>{row.group||"Все пользователи"} · {new Date(row.created).toLocaleDateString()}</small></div>;
 }
 return <main className="social22">
 <header><Link to="/galaxy/community">← Сообщество</Link> · <Link to="/friends">Друзья</Link>
 <h1>Учебная лента</h1>
 {id?<button onClick={()=>update("id",null)}>← К публикациям</button>:<button onClick={()=>edit(!compose)}>{compose?"Закрыть форму":"＋ Создать"}</button>}</header>
 <div role="status">{notice}</div>
 {!id&&data&&<>
 {compose&&<article><Composer {...{group,data,busy,act}}/></article>}
 <nav>{[["","Все"],["following","Подписки"],["joined","Мои"]].map(([key,label])=><button key={key} aria-pressed={key?params.has(key):!params.has("following")&&!params.has("joined")} onClick={()=>{query.delete("following");query.delete("joined");update(key,key?"1":"")}}>{label}</button>)}</nav>
 <form className="filters22" onSubmit={e=>{e.preventDefault();update("q",e.currentTarget.elements.q.value.trim())}}>
 <input key={params.get("q")} name="q" placeholder="Тема или автор" aria-label="Поиск" defaultValue={params.get("q")||""} maxLength={100}/>
 <button>Найти</button>
 <select aria-label="Фильтр формата" value={params.get("kind")||""} onChange={e=>update("kind",e.target.value)}><option value="">Все форматы</option>{Object.entries(kinds).map(([k,s])=><option key={k} value={k}>{s}</option>)}</select>
 <select aria-label="Фильтр группы" value={group} onChange={e=>update("group",e.target.value)}><option value="">Все группы и общая лента</option>{data.groups.map(g=><option key={g.id} value={g.id}>{g.title}</option>)}</select></form>
 {!data.items.length&&<p>Здесь пока нет публикаций. Попробуй другой фильтр или создай первую запись.</p>}
 {data.items.map(row=><article key={row.id}><small>{kinds[row.kind]} {row.starts&&new Date(row.starts).toLocaleString()}</small>
 <h2><button onClick={()=>update("id",row.id)}>{row.title}</button></h2>
 {author(row)}<p>{row.text.length>240?row.text.slice(0,240)+"…":row.text}</p><button onClick={()=>update("id",row.id)}>Открыть →</button></article>)}
 <nav>{page>0&&<button onClick={()=>update("page",page-1)}>← Назад</button>}{data.more&&<button onClick={()=>update("page",page+1)}>Далее →</button>}</nav>
 </>}
 {t&&<article key={t.id}>
 <small>{kinds[t.kind]}</small><h2>{t.title}</h2>{author(t)}<p>{t.text}</p>
 {t.starts&&<strong>{new Date(t.starts).toLocaleString()}</strong>}
 {t.kind==="watch"&&<Cinema topic={t}/>}
 {t.options?.map((opt,i)=><button key={i} aria-pressed={t.choice===i} disabled={busy} onClick={()=>act({id:t.id,op:"vote",choice:i})}>{opt} · {t.totals[i]}</button>)}
 {labels[t.kind]&&<div><p>Участники · {[t.author,...t.participants].join(", ")}</p>
 {!t.mine&&<button disabled={busy} onClick={()=>act({op:t.joined?"leave":"join",id:t.id})}>{t.joined?"Выйти":labels[t.kind]}</button>}</div>}
 {t.mine&&<button disabled={busy} onClick={()=>confirm("Удалить публикацию со всеми ответами?")&&act({op:"delete",id:t.id})}>Удалить публикацию</button>}
 <h3>{t.kind==="research"?"Дневник исследования":"Обсуждение"}</h3>
 {(t.mine||t.joined||!["research","club"].includes(t.kind))&&<form onSubmit={async e=>{e.preventDefault();const f=e.currentTarget;if(await act({op:"reply",id:t.id,text:f.elements.text.value}))f.reset()}}>
 <textarea name="text" required maxLength={1000} aria-label="Комментарий" placeholder={t.kind==="research"?"Метод, наблюдение или вывод":"Напиши комментарий"}/><button disabled={busy}>Отправить</button></form>}
 {t.replies.map(r=><div className="reply22" key={r.id}><b>{r.name}</b><p>{r.text}</p>
 {(r.mine||t.mine)&&<button disabled={busy} onClick={()=>act({op:"remove",id:t.id,reply:r.id})}>Удалить</button>}</div>)}
 </article>}
 </main>;
}
export default function Social(){
 const {user,loading}=useAuth();
 if(loading)return null;
 return user?<Feed key={user.username} username={user.username}/>:<Navigate to="/login" replace/>;
}