import Colony from "./Colony";
import VoiceRoom from "../components/VoiceRoom";
import {useEffect,useState} from "react";
import {Link,Navigate} from "react-router-dom";
import {api} from "../api/client";
import {useAuth} from "../context/useAuth";
import "./friends.css";

function Hall(){
 const [data,set]=useState(null);
 const [emblem,pick]=useState("☄");
 const [busy,wait]=useState(false);
 const [message,say]=useState("");
 const [version,reload]=useState(0);
 useEffect(()=>{
   const abort=new AbortController();
   api("/clans/",{signal:abort.signal}).then(set).catch(()=>{
     if(!abort.signal.aborted)say("Не удалось загрузить кланы.");
   });
   return ()=>abort.abort();
 },[version]);
 async function act(action,extra={}){
   if(busy)return;
   wait(true);
   say("");
   try{
     await api("/clans/",{method:"POST",body:{action,...extra}});
     set(await api("/clans/"));
     if(action==="invite")say("Приглашение отправлено");
   }catch(e){
     say(e.status===409?"Название уже занято или состав изменился.":e.status===403?"Проверь, что вы друзья и игрок ещё не в клане.":"Не удалось выполнить действие. Обнови список.");
   }finally{wait(false)}
 }
 const clan=data?.current;
 return <section className="crew clans">
  <header>
    <Link to="/galaxy/community">← Сообщество</Link> · <Link to="/league">Звёздная лига →</Link>
    <Link className="choice-pill" to="/alliance">✦ База альянса</Link>
    <h1>{clan?clan.emblem+" "+clan.title:"Кланы"}</h1>
    <p>В рейтинг идёт опыт действующих участников с момента вступления. У каждого игрока один клан.</p>
    {!data && (message ? <button type="button" onClick={()=>{say("");reload(n=>n+1)}}>Загрузить клан ещё раз</button> : <p role="status">Загружаю клан…</p>)}
    {data&&!clan&&<p>Чтобы открыть голосовую комнату, создай клан или прими приглашение.</p>}
    {data&&!clan&&<form onSubmit={e=>{e.preventDefault();act("create",{title:e.target.elements.title.value.trim(),emblem})}}>
      <div className="emblems">{["☄","⚡","♞","✦","☀","☾"].map(icon=><button type="button" key={icon} aria-pressed={icon===emblem} onClick={()=>pick(icon)}>{icon}</button>)}</div>
      <input aria-label="Название клана" name="title" placeholder="Название клана" minLength={3} maxLength={40} required/>
      <button disabled={busy}>Создать клан</button>
    </form>}
    {clan?.owner&&<form onSubmit={e=>{e.preventDefault();act("invite",{username:e.target.elements.username.value.trim()})}}>
      <input name="username" aria-label="Логин друга" required placeholder="Логин друга"/>
      <button disabled={busy}>Пригласить</button>
    </form>}
    <div role="status">{message}</div>
  </header>
  <nav><Link className="choice-pill" to="/friends">Мои друзья</Link>
    <button disabled={busy} onClick={()=>reload(v=>v+1)}>Обновить</button></nav>
  {data?.invites.map(c=><article key={c.id}><strong>{c.emblem} {c.title}</strong>
    <button disabled={busy} onClick={()=>act("accept",{id:c.id})}>Вступить</button>
    <button className="secondary" disabled={busy} onClick={()=>act("decline",{id:c.id})}>Отклонить</button>
  </article>)}
  {clan&&<><VoiceRoom key={"voice-"+clan.id} kind="clan" id={clan.id}/><Colony key={"colony-"+clan.id} id={clan.id}/><h2>Экипаж · {clan.members.length}</h2>
    {clan.members.map(m=><article key={m.name}><Link to={"/profiles/"+encodeURIComponent(m.name)}>{m.name}{m.captain&&" · Капитан"}</Link><b>{m.points} XP</b></article>)}
    <button disabled={busy} onClick={()=>{if(confirm("Выйти из клана? Твой вклад исчезнет из рейтинга. "+(clan.members.length===1?"Клан будет удалён.":clan.owner?"Капитаном станет следующий участник.":"")))act("leave")}}>Покинуть клан</button></>}
  <h2>Рейтинг кланов · Топ 30</h2>
  {data?.leaders.map((c,i)=><article key={c.id}><span>#{i+1}</span><strong>{c.emblem} {c.title}</strong><b>{c.points} XP</b></article>)}
  {data&&!data.leaders.length&&<p>Создай первый клан и пригласи друзей.</p>}
 </section>;
}

export default function Clans(){
 const {user,loading}=useAuth();
 if(loading)return null;
 return user?<Hall key={user.username}/>:<Navigate to="/login" replace/>;
}


