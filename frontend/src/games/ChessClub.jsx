import {useEffect,useState,useRef} from "react";
import {Link} from "react-router-dom";
import {api} from "../api/client";
import {useAuth} from "../context/useAuth";

const url="/games/chess/studio/";
export default function ChessClub({position,load}){
 const {user}=useAuth();
 const [data,set]=useState(null),[error,say]=useState(""),[busy,lock]=useState(false);
 const [name,title]=useState(""),[code,enter]=useState(""),[note,write]=useState("");
 const [search,seek]=useState(false),[base,remember]=useState(null);
 const seq=useRef(0);
 const club=data?.club;
 const stale=club&&club.version!==(base??0);
 useEffect(()=>{
   if(!user)return;
   let active=true;
   async function sync(){
     if(busy||document.hidden)return;
     const n=++seq.current;
     try{
       const d=await api(url,search?{method:"POST",body:{action:"find"}}:{});
       if(active&&seq.current===n){set(d);if(d.match)seek(false)}
     }catch{if(active)say("Связь с клубом прервалась. Проверь сеть.")}
   }
   sync();
   const timer=setInterval(sync,search?3000:7000);
   return ()=>{active=false;clearInterval(timer)};
 },[user,search,busy]);
 async function send(action,values={}){
   ++seq.current;
   lock(true);say("");
   try{
     const d=await api(url,{method:"POST",body:{action,...values}});
     set(d);
     if(action==="find"||action==="cancel")seek(action==="find"&&!d.match);
     if(action==="share")remember(d.club.version);
     if(["create","join","leave"].includes(action)){remember(null);write("")}
   }catch{say(action==="share"?"Не сохранено. Проверь версию разбора и ходы.":"Не удалось выполнить действие. Проверь данные и подключение.")}
   finally{lock(false)}
 }
 if(!user)return <Link to="/login">Войди для рейтинговых партий и клубов →</Link>;
 return <div className="cc-club">
   <h3>Рейтинг · {data?.rating??"…"}</h3>
   <p>{data?.games||0} партий · Эло от 1200 · 5 минут на игрока. Подбор ищет ближайшего по рейтингу. Оставайся на странице.</p>
   {data?.match?<Link className="cc-match" to={"/games/chess/"+data.match}>Открыть рейтинговую партию →</Link>:
    <button disabled={busy} onClick={()=>send(search||data?.waiting?"cancel":"find")}>{search||data?.waiting?"Идёт поиск · отменить":"Найти соперника"}</button>}
   {error&&<p role="alert">{error}</p>}
   {data&&!club&&<>
     <h3>Шахматный клуб</h3>
     <input aria-label="Название клуба" maxLength={48} placeholder="Название клуба" value={name} onChange={e=>title(e.target.value)}/>
     <button disabled={busy||!name.trim()} onClick={()=>send("create",{title:name})}>Создать клуб</button>
     <input aria-label="Код клуба" placeholder="Код приглашения" value={code} onChange={e=>enter(e.target.value)}/>
     <button disabled={busy||!code.trim()} onClick={()=>send("join",{club:code.trim()})}>Вступить по коду</button>
   </>}
   {club&&<>
     <h3>{club.title}</h3>
     <label>Код приглашения<input readOnly onFocus={e=>e.target.select()} value={club.id}/></label>
     <p>{club.members.map(([name,r])=>name+" · "+r).join(" / ")}</p>
     <h3>Совместный анализ · версия {club.version}</h3>
     {club.version>0&&<>
       <p>{club.study.author} · {club.study.note}</p>
       <button onClick={()=>{load(club.study);write(club.study.note);remember(club.version)}}>Открыть позицию клуба</button>
       {stale&&<small>Открой новую версию для продолжения. Она заменит локальную позицию.</small>}
     </>}
     <textarea maxLength={300} aria-label="Комментарий" placeholder="Объясни свой вариант" value={note} onChange={e=>write(e.target.value)}/>
     <button disabled={busy||stale||!position} onClick={()=>send("share",{club:club.id,version:club.version,...position,note})}>Опубликовать ходы и стрелки</button>
     {!position&&<small>Для публикации начни с обычной начальной позиции. До 400 полуходов.</small>}
     <button disabled={busy} onClick={()=>{if(confirm("Выйти из клуба? После выхода последнего участника разбор удаляется."))send("leave")}}>Выйти из клуба</button>
   </>}
 </div>;
}
