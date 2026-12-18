import {useEffect,useState} from "react";
import {Link,useNavigate,useSearchParams} from "react-router-dom";
import {api} from "../api/client";
import "./liveLobby.css";

export default function LiveLobby(){
 const go=useNavigate(),[params]=useSearchParams();
 const [code,setCode]=useState(params.get("join")?.slice(0,8)||"");
 const [groups,list]=useState(null),[group,pick]=useState(""),[detail,show]=useState(null);
 const [mode,setMode]=useState("quick"),[busy,lock]=useState(false),[error,warn]=useState("");
 useEffect(()=>{
  let live=true;
  api("/practice/groups/").then(rows=>{
   if(!live)return;
   const owned=rows.filter(g=>g.owner);
   list(owned);pick(owned[0]?.id||"");
  }).catch(()=>{if(live)warn("Не удалось загрузить группы. Обнови страницу.")});
  return ()=>{live=false};
 },[]);
 useEffect(()=>{
  if(!group||mode==="quick")return;
  let live=true;
  api("/practice/groups/"+group+"/").then(d=>{if(live)show(d)}).catch(()=>{if(live)warn("Группа недоступна.")});
  return ()=>{live=false};
 },[group,mode]);
 async function launch(e){
  e.preventDefault();
  if(busy)return;
  lock(true);warn("");
  const f=new FormData(e.currentTarget);
  try{
   let id=group;
   if(!id){
    const created=await api("/practice/groups/",{method:"POST",body:{title:f.get("title")}});
    list(old=>[created,...old]);pick(created.id);id=created.id;
   }
   const body=mode==="quick"?{group_id:id,count:Number(f.get("count"))}:{group_id:id,practice_id:f.get("task"),teams:mode==="teams"};
   const room=await api("/practice/live/",{method:"POST",body});
   go("/live-quiz/"+room.code);
  }catch(err){warn(err.status===423?err.message:"Не удалось открыть комнату. Проверь группу и задание.")}
  finally{lock(false)}
 }
 async function join(e){
  e.preventDefault();if(busy)return;
  lock(true);warn("");
  try{
   const r=await api("/practice/live/"+code+"/join/",{method:"POST"});
   go("/live-quiz/"+r.code);
  }catch{warn("Проверь код. Блиц принимает игроков до старта, а для задания нужно состоять в группе.")}
  finally{lock(false)}
 }
 const ready=mode==="quick"||!!(group&&detail?.assignments?.length&&(mode!=="teams"||detail.members?.length>=2));
 return <>
 <div className="quiz-hub">
 <form className="quiz-host" onSubmit={launch}>
 <small>✦ ВЕДУЩИЙ</small><h2>Создать игру</h2>
 <p>Выбери режим, отправь код друзьям и запусти первый вопрос, когда все войдут.</p>
 <label>Режим<select value={mode} onChange={e=>{setMode(e.target.value);warn("")}}>
 <option value="quick">Блиц с друзьями</option><option value="class">Задание группы</option><option value="teams">Две команды</option></select></label>
 {groups===null?<p>Загрузка групп…</p>:<>
 <label>Группа ведущего<select value={group} onChange={e=>{pick(e.target.value);show(null)}}>
 {groups.map(g=><option key={g.id} value={g.id}>{g.title}</option>)}
 <option value="">Создать новую группу</option></select></label>
 {!group&&mode==="quick"&&<label>Название новой группы<input name="title" required maxLength={100} defaultValue="Мои викторины"/></label>}
 {mode==="quick"?<>
 <label>Случайные вопросы из банка<select name="count">{[3,5,10].map(n=><option key={n} value={n}>{n} вопросов</option>)}</select></label>
 <p>По коду можно войти только в игру. Доступ к группе останется закрытым.</p></>:<>
 {!group?<Link to="/groups">Создать группу и назначить задание →</Link>:!detail?<p>Загрузка…</p>:<>
 {detail.assignments.length?<label>Задание<select name="task">{detail.assignments.map(a=><option key={a.id} value={a.id}>{a.title} · {a.total}</option>)}</select></label>:<p>Сначала назначь группе тест.</p>}
 {mode==="teams"&&detail.members.length<2&&<p>Для командной игры пригласи минимум двух участников в группу.</p>}
 <Link to={"/groups/"+group}>Открыть группу →</Link></>}
 <p>Участники группы получат уведомление о запуске.</p></>}
 <button disabled={!ready||busy}>Создать комнату →</button></>}
 </form>
 <form className="quiz-guest" onSubmit={join}><small>◈ ИГРОК</small><h2>Войти по коду</h2>
 <p>Введи 8 символов от ведущего. Дождись первого вопроса и выбери ответ.</p>
 <label>Код игры<input autoComplete="off" required pattern="[0-9A-F]{8}" value={code} onChange={e=>setCode(e.target.value.toUpperCase().replace(/[^0-9A-F]/g,"").slice(0,8))} placeholder="A1B2C3D4"/></label>
 <button disabled={busy||code.length!==8}>Войти в игру →</button>
 </form></div>{error&&<p role="alert">{error}</p>}</>;
}

export function Invite({code,room}){
 const [state,set]=useState("");
 const url=location.origin+"/live-quiz?join="+code;
 return <section className="quiz-invite"><small>КОД ИГРЫ</small><strong>{code}</strong>
 {room?.host&&room.phase==="waiting"&&<>
 <p>{room.players!=null?"Вошли игроков · "+room.players+" · После старта вход закроется.":"Пригласи участников учебной группы."}</p>
 <button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(url);set("Ссылка скопирована")}catch{set(url)}}}>Скопировать приглашение</button>
 <p role="status">{state}</p></>}</section>;
}