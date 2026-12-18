import {Partners,Workspace} from "../components/Collaboration";
import VoiceRoom from "../components/VoiceRoom";
import {useEffect, useState} from "react";
import LiveChat from "../components/LiveChat";
import {Link, Navigate, useParams, useSearchParams} from "react-router-dom";
import {api} from "../api/client";
import {useAuth} from "../context/useAuth";
import "./friends.css";

const sections = {received:"Входящие заявки", friends:"Мои друзья", sent:"Отправленные заявки"};
const errors = {404:"Проверь логин. Добавить можно другого активного пользователя.",409:"Статус уже изменился. Проверь список.",429:"Повторную заявку можно отправить через сутки."};

function Marathon({friend, mission:{goal,mine,peer,days}}){
  const shared=days.filter(Boolean).length;
  const done=days.at(-1);
  return <details className="pair-run">
    <summary>✦ Марафон вдвоём · {shared}/7 <b>{done?"Сегодня выполнено":"Сегодня "+(mine+peer)+"/"+(goal*2)}</b></summary>
    <p>Каждому нужно пройти {goal} теста с начислением XP за день. Общий день засчитывается, когда оба справились.</p>
    <div className="pair-week">
      {["Пн","Вт","Ср","Чт","Пт","Сб","Вс"].map((day,i)=>
        <span key={day} aria-current={i===days.length-1?"date":undefined} data-won={!!days[i]}>
          {day}<strong>{days[i]?"✓":i<days.length-1?"–":"·"}</strong>
        </span>)}
    </div>
    {[["Ты",mine],[friend,peer]].map(([label,count],i)=><div className="pair-score" key={i}>
      <span>{label}</span><progress aria-label={label} max={goal} value={count}/>{count}/{goal}
    </div>)}
    <p>{shared===7?"Недельный марафон пройден!":done?"День засчитан. Завтра новая цель.":mine===goal?"Твоя часть готова. Осталось дождаться друга.":"Выбирай тему для следующего теста."}</p>
    <Link to="/challenges">К заданиям →</Link>
    <small>Новая неделя начинается в понедельник в 00:00 по Душанбе.</small>
  </details>;
}

function FriendNews({rows}){
  const {user}=useAuth();
  const [page,show]=useState(0);
  const [opened,toggle]=useState(false);
  const [reports,set]=useState(null);
  const friends=rows.filter(r=>r.status==="friends");
  const offset=Math.min(page,Math.max(0,Math.ceil(friends.length/4)-1));
  const rooms=friends.slice(offset*4,offset*4+4).map(r=>r.room).join(",");
  const owner=user?.username;
  useEffect(()=>{
    if(!opened||!rooms||!owner)return;
    const controller=new AbortController();
    const get=url=>api(url,{signal:controller.signal}).catch(()=>null);
    async function load(){
      const [league,...planets]=await Promise.all([get("/league/"),...rooms.split(",").map(id=>get("/orbit/visit/"+id+"/"))]);
      if(controller.signal.aborted)return;
      const entries=planets.filter(Boolean).map(p=>{
        const key="ds-visit:"+JSON.stringify([owner,p.name]);
        let before=null;
        try{
          before=JSON.parse(localStorage.getItem(key));
          localStorage.setItem(key,JSON.stringify({xp:p.xp,count:p.built.length}));
        }catch{/* Private browsing can disable storage. */}
        return {...p,gain:p.xp-(before?.xp??p.xp),added:p.built.length-(before?.count??p.built.length),
          chess:league?.chess?.find(r=>r.name===p.name),study:league?.study?.find(r=>r.name===p.name)};
      });
      set({rooms,entries});
    }
    load();
    return ()=>controller.abort();
  },[opened,rooms,owner]);
  if(!friends.length)return null;
  return <details className="stats-card space-y-3 rounded-xl p-4" onToggle={e=>toggle(e.currentTarget.open)}>
    <summary className="cursor-pointer">Планеты друзей и результаты лиги</summary>
    <small>Изменения с прошлого просмотра на этом устройстве. Места в лиге за неделю.</small>
    {reports?.rooms!==rooms?<p>Загрузка…</p>:friends.slice(offset*4,offset*4+4).map(r=>{
      const p=reports.entries.find(item=>item.name===r.username);
      return <div key={r.room} className="rounded-xl border border-slate-600 p-3">
        <Link className="choice-pill" to={"/orbit/visit/"+r.room}>{r.username} ↗</Link>
        {p?<><p>{p.xp} XP {p.gain>0&&"(+"+p.gain+")"} · Построек от игрока · {p.built.length} {p.added>0&&"(+"+p.added+")"}</p>
          {p.chess&&<p>♞ Шахматы · №{p.chess.rank} · Побеждено соперников · {p.chess.points}</p>}
          {p.study&&<p>✦ Учёба · №{p.study.rank} · {p.study.points} XP</p>}</>:<p>Планета недоступна</p>}
      </div>;
    })}
    {friends.length>4&&<div className="choice-pills">
      <button disabled={!offset} onClick={()=>show(offset-1)}>Назад</button>
      <button disabled={(offset+1)*4>=friends.length} onClick={()=>show(offset+1)}>Далее</button>
    </div>}
  </details>;
}

function Contacts({initial}){
  const [name,change]=useState(initial);
  const [rows,set]=useState(null);
  const [message,say]=useState("");
  const [busy,wait]=useState(false);
  const [revision,refresh]=useState(0);
  useEffect(()=>{
    if(busy)return;
    const controller=new AbortController();
    let pending=false;
    async function load(){
      if(pending||document.hidden)return;
      pending=true;
      try{
        const result=await api("/friends/",{signal:controller.signal});
        if(!controller.signal.aborted)set(result);
      }catch{
        if(!controller.signal.aborted)say("Не удалось обновить список. Проверь подключение.");
      }finally{pending=false}
    }
    load();
    const id=setInterval(load,20000);
    document.addEventListener("visibilitychange",load);
    return ()=>{clearInterval(id);controller.abort();document.removeEventListener("visibilitychange",load)};
  },[busy,revision]);

  async function act(action,username){
    if(busy)return;
    if(action==="remove"&&!window.confirm("Удалить "+username+" из друзей?"))return;
    wait(true);
    say("");
    try{
      await api("/friends/",{method:"POST",body:{action,username}});
      if(action==="send"){change("");say("Заявка отправлена пользователю "+username)}
      refresh(v=>v+1);
    }catch(e){say(errors[e.status]||"Не удалось выполнить действие. Попробуй ещё раз.")}
    finally{wait(false)}
  }
  return <section className="crew">
    <header>
      <Link to="/galaxy/community">← Сообщество</Link> · <Link to="/social">Учебная лента</Link> · <Link to="/clans">Кланы →</Link>
      <h1>Друзья</h1><Link className="choice-pill" to="/orbit/atlas">Атлас друзей</Link>{" "}<Link className="choice-pill" to="/expeditions">✦ Экспедиции с друзьями</Link>
      <form onSubmit={e=>{e.preventDefault();act("send",name.trim())}}>
        <input aria-label="Логин пользователя" placeholder="Введи точный логин" value={name} onChange={e=>change(e.target.value)} maxLength={150} required/>
        <button disabled={busy||!name.trim()}>Отправить заявку</button>
      </form>
      <div role="status">{message}</div>
    </header>
    <Partners/>
    {rows&&<FriendNews rows={rows}/>}
    {rows?.some(r=>r.mission?.peer>0)&&<section className="stats-card space-y-3 rounded-xl p-4">
      <h2>Активность друзей сегодня</h2>
      {rows.filter(r=>r.mission?.peer>0).map(r=><p key={r.room}>
        <Link className="choice-pill" to={"/orbit/visit/"+r.room}>{r.username} ↗</Link>{" "}
        {r.mission.peer>=r.mission.goal?"Выполнена дневная цель марафона":"Начат марафон · "+r.mission.peer+"/"+r.mission.goal}
        {r.mission.days.every(Boolean)&&r.mission.days.length===7?" · Вместе всю неделю!":""}
      </p>)}
    </section>}
    {rows===null && <button onClick={()=>refresh(v=>v+1)}>Обновить список</button>}
    {rows?.length===0 && <p>Здесь появятся друзья и заявки. Можно пригласить знакомого из его профиля в <Link to="/leaderboard">рейтинге</Link>.</p>}
    {Object.entries(sections).map(([key,title])=>{
      const group=rows?.filter(r=>r.status===key);
      if(!group?.length)return null;
      return <section key={key}><h2>{title} · {group.length}</h2>
        {group.map(r=><article key={r.username}>
          <Link to={"/profiles/"+encodeURIComponent(r.username)}>
            {r.username}
            {key==="friends" && <small data-online={r.online}>{r.online?"● В сети":r.last_seen_at?"Последний визит "+new Date(r.last_seen_at).toLocaleString("ru"):"Не в сети"}</small>}
          </Link>
          {key==="received" && <button disabled={busy} onClick={()=>act("accept",r.username)}>Принять</button>}
          {r.room && <Link className="dm-link" to={"/expeditions?room="+r.room}>В полёт</Link>}
          {r.room && <Link className="dm-link" to={"/orbit/visit/"+r.room}>🪐 В гости</Link>}
          {r.room && <Link className="dm-link" to={"/friends/"+r.room}>Написать {r.unread>0 && <b>· {r.unread}</b>}</Link>}
          <button className="secondary" disabled={busy} onClick={()=>act({received:"decline",sent:"cancel",friends:"remove"}[key],r.username)}>
            {{received:"Отклонить",sent:"Отменить заявку",friends:"Удалить из друзей"}[key]}
          </button>
          {r.mission && <Marathon friend={r.username} mission={r.mission}/>}
        </article>)}
      </section>;
    })}
  </section>;
}

export default function Friends(){
  const {user,loading}=useAuth();
  const [params]=useSearchParams();
  const initial=params.get("user")||"";
  if(loading)return null;
  return user?<Contacts key={JSON.stringify([user.username,initial])} initial={initial}/>:<Navigate to="/login" replace/>;
}


export function DirectChat(){
  const {user,loading}=useAuth();
  const {room}=useParams();
  if(loading)return null;
  if(!user)return <Navigate to="/login" replace/>;
  if(!/^[1-9][0-9]{0,17}$/.test(room))return <Navigate to="/friends" replace/>;
  return <div className="dm-room">
    <Link className="choice-pill" to="/friends">← Друзья</Link>
    <VoiceRoom key={"voice:"+user.username+":"+room} kind="direct" id={room}/>
    <Workspace key={"docs:"+user.username+":"+room} room={room} username={user.username}/>
    <LiveChat direct key={user.username+":"+room} endpoint={"/friends/"+room+"/"}
      socketPath={"/ws/chess/chat/direct/"+room+"/"} username={user.username} lang="ru"/>
  </div>;
}




