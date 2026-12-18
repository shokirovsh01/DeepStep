import {Crew,Portrait,Garage} from "./Crew";
import Architect,{Surface} from "./Architect";
import Economy from "./Economy";
import Atlas from "./Atlas";
import CityView from "./CityView";
import {Hull} from "./Hull";
import {titles} from "./shipTitles";
import "./celestial.css";
import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useParams } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../context/useAuth";
import "./orbit.css";

const stages = [
  [0,"Курсант","Океан"], [25,"Пилот","Острова"], [100,"Навигатор","Леса"],
  [250,"Капитан","Города"], [500,"Адмирал","Лунная станция"]
];
const colors = {
  ocean:["Лазурь","#53baff"], jade:["Нефрит","#37ebba"],
  ember:["Марс","#ff805a"], aurora:["Аврора","#ca8aff"]
};

const buildings={array:"Солнечная ферма",dome:"Обсерватория",port:"Космодром"};

function Flight({ design, level, built=[], ship, ring="bare" }) {
  const [angle, turn] = useState(-35);
  return <div className="pilot-sky">
    <i/><i/>
    <div className="pilot-track">
      <div className="pilot-world" key={level}>
        {design?<Surface design={design}/>:level > 0 && <svg viewBox="0 0 200 200" aria-hidden="true">
          <path fill={level > 1 ? "#54be96" : "#ebc187"} d="M0 50L44 20 80 30 93 56 65 71 73 90 48 93 33 72 0 85ZM88 103L124 83 145 100 164 121 130 158 100 182 106 140ZM150 0L130 52 180 85 200 69V0Z"/>
          {level > 2 && Array.from({length:48},(_,i)=><circle key={i} cx={108+Math.sin(i*31)*18+i/3} cy={110+i%26} r="1.2" fill="#ffed9b"/>)}
        </svg>}
      </div>
      <div aria-hidden="true" className="saturn" data-ring={ring}/>
      <svg className="colony" viewBox="0 0 200 200" aria-label={built.map(id=>buildings[id]).join(", ")}>
        {built.includes("array") && <g transform="rotate(-46 100 100)" stroke="#a5efff" fill="#3867cf"><path d="M100 35V17M85 13H115V26H85ZM95 13V26M105 13V26M85 19H115"/></g>}
        {built.includes("dome") && <g fill="#9acafa" stroke="#fff"><path d="M87 32A13 14 0 0 1 113 32Z"/><path d="M93 19L88 10" strokeWidth="5"/><circle cx="91" cy="26" r="2" fill="white"/></g>}
        {built.includes("port") && <g transform="rotate(52 100 100)" fill="#fff"><path d="M95 25Q94 12 100 6Q106 12 105 25L112 32H88Z"/><circle cx="100" cy="17" r="3" fill="#399fde"/></g>}
      </svg>
      {level >= 4 && <b/>}
      <div className="pilot-ship" style={{transform:"rotate("+angle+"deg)"}}>
        <svg viewBox="0 0 80 60" width="64" aria-hidden="true"><Hull model={ship}/></svg>
      </div>
    </div>
    <div className="pilot-controls">{[-1,1].map(d=><button key={d} aria-label={d<0?"Повернуть влево":"Повернуть вправо"} onClick={()=>turn(a=>a+d*45)}>{d<0?"↶":"↷"}</button>)}</div>
  </div>;
}

const effects = {
  array:"+2 к ежедневной награде",
  dome:"+3 за «Исследование»",
  port:"+10 за «Экспедицию»"
};
const missions = {
  launch:["Старт","Получи XP за тест сегодня","/daily","☄","#ffbb80"],
  research:["Исследование","Заработай 5 XP в тестах сегодня","/challenges","✧","#8ee7ff"],
  expedition:["Экспедиция","Получай XP в тестах 3 дня за неделю","/challenges","♢","#c2a6ff"]
};

function Missions({list,busy,update}){
  if(!list)return null;
  return <div className="mission-log">
    <h2>Миссии колонии</h2>
    {Object.entries(list).map(([id,m])=>{
      const [name,description,path,icon,tone]=missions[id];
      return <article key={id} style={{"--signal":tone}}>
        <span aria-hidden="true">{icon}</span>
        <div><strong>{name}</strong><p>{description}</p>
          <progress max={m.goal} value={m.progress} aria-label={name}/>
          <small>{m.progress} / {m.goal} · {m.reward} ✦</small>
        </div>
        {m.claimed?<b>Получено ✓</b>:m.progress>=m.goal?
          <button disabled={busy} onClick={()=>update(id)}>Забрать {m.reward} ✦</button>:
          <Link to={path}>К тестам →</Link>}
      </article>
    })}
    <p>День начинается в полночь по Душанбе, неделя — в понедельник.</p>
  </div>;
}

function Hangar({data,busy,update,preview,inspect}){
  const [slot,select]=useState("ship");
  const list=slot==="ship"?data.ships:data.rings;
  const current=preview||data[slot];
  const cost=list[current];
  const owned=data.wardrobe.includes(current);
  return <section className="hangar" id="hangar">
    {slot==="ship"&&<Garage ship={current}/>}
    <h2>Ангар · {data.balance} ✦</h2>
    <div className="hangar-tabs">{["ship","ring"].map(k=><button key={k} disabled={busy} aria-pressed={slot===k}
      onClick={()=>{select(k);inspect(null)}}>{k==="ship"?"Корабли":"Кольца планеты"}</button>)}</div>
    <div className="hangar-grid">{Object.entries(list).map(([id,price])=>
      <button key={id} disabled={busy} aria-pressed={id===current} onClick={()=>inspect(id)}>
        {slot==="ship"?<svg viewBox="0 0 80 60" aria-hidden="true"><Hull model={id}/></svg>:
          <div className="ring-sample"><div className="saturn" data-ring={id}/></div>}
        <strong>{titles[id]}</strong>
        <small>{id===data[slot]?"Выбрано":data.wardrobe.includes(id)?"В коллекции":price+" ✦"}</small>
      </button>)}</div>
    {current!==data[slot]&&<div className="hangar-tabs">
      <button disabled={busy||(!owned&&cost>data.balance)} onClick={async()=>{if(await update(current))inspect(null)}}>
        {owned?"Выбрать":cost>data.balance?"Не хватает "+(cost-data.balance)+" ✦":"Купить и выбрать за "+cost+" ✦"}
      </button>
      <button disabled={busy} onClick={()=>inspect(null)}>Отмена</button>
    </div>}
  </section>;
}

const districts = ["Базовая станция","Жилой квартал","Научный центр","Высотный район","Орбитальный лифт"];
function City({data,level,guest=false}) {
  const [preview,setPreview]=useState(null);
  const phase=preview??level;
  const {skin,xp,built=[]}=data;
  const next=stages[level+1];
  return <section className="orbit-city" aria-label="Развитие города">
    <small>{preview===null?"ГОРОД":"ПРОСМОТР"} · {colors[skin][0]}</small>
    <h2>{districts[phase]}</h2>
    <CityView phase={phase} skin={skin} built={built}/>
    <div>{stages.map(([goal],i)=><button key={goal} aria-label={districts[i]+", "+goal+" XP"} aria-pressed={phase===i}
      onClick={()=>setPreview(i===level?null:i)}>{goal} XP</button>)}</div>
    <p>{preview!==null?"Предпросмотр · "+stages[phase][0]+" XP":next?"До этапа «"+districts[level+1]+"» осталось "+(next[0]-xp)+" XP.":"Город достиг максимального уровня."}</p>
    {preview!==null?<button onClick={()=>setPreview(null)}>Вернуться к городу</button>:!guest&&next&&<Link to="/challenges">Заработать XP в тестах →</Link>}
  </section>;
}
function Visit({room}){
  const [data,set]=useState(null);
  useEffect(()=>{
    const controller=new AbortController();
    api("/orbit/visit/"+room+"/?crew=1",{signal:controller.signal}).then(set).catch(()=>{
      if(!controller.signal.aborted)set(false);
    });
    return ()=>controller.abort();
  },[room]);
  if(!data)return <div>{data===null?"Подлетаем…":"Планета недоступна."} <Link to="/friends">К друзьям</Link></div>;
  const level=stages.filter(([xp])=>data.xp>=xp).length-1;
  return <section className="pilot" data-crew={data.equipped?.theme} style={{"--planet":colors[data.skin][1]}}>
    <div className="colony-panel"><Flight design={data.design} level={level} built={data.built} ship={data.ship} ring={data.ring}/><Architect data={data}/><City data={data} level={level} guest/></div>
    <div className="pilot-info">
      {data.equipped&&<Portrait gear={data.equipped}/>}
      <small>В ГОСТЯХ · {stages[level][1]}</small><h1>{data.name}</h1>
      <strong>{stages[level][2]} · {data.xp} XP</strong>
      <h2>Флагман «{titles[data.ship]}»</h2>
      <p>{colors[data.skin][0]} · {titles[data.ring]}</p>
      <h2>Колония</h2><p>{data.built.map(id=>buildings[id]).join(" · ")||"Пока без построек"}</p>
      <Link to={"/friends/"+room}>Написать другу →</Link>
      <Link to="/orbit/atlas">← Атлас друзей</Link><Link to="/orbit">Моя планета →</Link><Link to="/friends">← Друзья</Link>
    </div>
  </section>;
}

function Passport({ name }) {
  const [preview,inspect]=useState(null);
  const [data, set] = useState(null);
  const [busy, wait] = useState(false);
  const [error, warn] = useState(false);
  useEffect(()=>{
    const controller = new AbortController();
    api("/orbit/", {signal:controller.signal}).then(set).catch(()=>{if(!controller.signal.aborted) warn(true)});
    return ()=>controller.abort();
  },[]);
  const {hash}=useLocation();
  const ready=Boolean(data?.gear);
  useEffect(()=>{
    if(ready&&["#crew","#architect"].includes(hash))document.getElementById(hash.slice(1))?.scrollIntoView({block:"start"});
  },[ready,hash]);
  async function update(action) {
    wait(true);
    warn(false);
    try { set(await api("/orbit/",action?{method:"POST",body:typeof action==="string"?{action}:action}:{})); return true; }
    catch { warn(true); }
    finally { wait(false); }
  }
  const retry = error && <button onClick={()=>update()}>Не удалось обновить паспорт. Загрузить снова</button>;
  if (!data) return retry || <p>Загружаем орбиту…</p>;
  const level = stages.filter(([xp])=>data.xp>=xp).length-1;
  const next = stages[level+1];
  return <section className="pilot" data-crew={data.equipped?.theme} style={{"--planet":colors[data.skin][1]}}>
    <div className="colony-panel"><Flight design={data.design} level={level} built={data.built} ship={preview in (data.ships||{})?preview:data.ship} ring={preview in (data.rings||{})?preview:data.ring}/>
      <nav className="planet-jumps" aria-label="Разделы планеты">
        <Link to="/orbit/economy#fleet">Флотилия</Link><Link to="/orbit/economy">Экономика</Link><Link to="/orbit/atlas">Атлас друзей</Link><a href="#architect">Конструктор</a>
        {data.gear&&<a href="#crew">Инвентарь</a>}
        {data.season&&<a href="#season">Сезон</a>}
        {data.wardrobe&&<a href="#hangar">Ангар</a>}
        <a href="#passport">Паспорт</a><a href="#atmosphere">Атмосферы</a>
      </nav>
      <Architect data={data} busy={busy} update={update}/>
      <City data={data} level={level}/>
      {data.gear&&<Crew data={data} busy={busy} update={update}/>}
      {data.season&&<Season season={data.season} busy={busy} update={update}/>}
      {data.wardrobe&&<Hangar data={data} busy={busy} update={update} preview={preview} inspect={inspect}/>} 
      <Missions list={data.missions} busy={busy} update={update}/>
    </div>
    <div className="pilot-info">
      <small id="passport">КОСМИЧЕСКИЙ ПАСПОРТ · {stages[level][1]}</small>
      <h1>{name}</h1>
      <strong>{stages[level][2]} · {data.xp} XP</strong>
      <progress aria-label="Развитие планеты" value={data.xp} max={next?.[0] || data.xp}/>
      {next && <p>Ещё {next[0]-data.xp} XP до этапа «{next[2]}»</p>}
      <h2 aria-live="polite">✦ {data.balance} монет · Серия {data.streak} дн.</h2>
      <button disabled={busy||data.claimed} onClick={()=>update("claim")}>{data.claimed?"Награда получена ✓":"Забрать награду +"+data.bonus+" ✦"}</button>
      <p>Забирай бонус каждый день до полуночи по Душанбе. За каждые 5 XP получай ещё 1 монету.</p>
      <h2 id="atmosphere">Магазин атмосфер</h2>
      <div className="pilot-shop">{Object.entries(colors).map(([id,[label,color]])=>{
        const owned=data.owned.includes(id);
        return <button key={id} disabled={busy||data.skin===id||(!owned&&data.balance<data.prices[id])} onClick={()=>update(id)}>
          <span style={{background:color}}/>{label} · {data.skin===id?"✓":owned?"Выбрать":data.prices[id]+" ✦"}
        </button>
      })}</div>
      {data.buildings && <>
        <h2>Строительство</h2>
        <div className="pilot-shop">{Object.entries(data.buildings).map(([id,cost])=>
          <button key={id} disabled={busy||data.built.includes(id)||data.balance<cost} onClick={()=>update(id)}>
            {buildings[id]}<small className="structure-effect">{effects[id]}</small> {data.built.includes(id)?"Построено":"Построить за "+cost+" ✦"}
          </button>)}</div>
      </>}
      {retry}
      <Link to="/friends">В гости к друзьям →</Link>
      <Link to="/league">✦ Турниры и сезонные награды</Link>
      <Link to="/expeditions">✦ Экспедиции с друзьями</Link>
      <Link to="/flight">✧ Свободный полёт</Link>
      <Link to="/galaxy">← К карте галактики</Link>
    </div>
  </section>;
}

export default function Orbit() {
  const {user,loading}=useAuth();
  const {room}=useParams();
  const {pathname}=useLocation();
  if(!loading&&user&&pathname==="/orbit/economy")return <Economy key={user.username}/>;
  if(!loading&&user&&pathname==="/orbit/atlas")return <Atlas key={user.username}/>;
  if(loading)return null;
  if(user&&room)return <Visit key={user.username+":"+room} room={room}/>;
  return user ? <Passport key={user.username} name={user.username}/> : <Navigate to="/login" state={{next:pathname}} replace/>;
}







const objectives=[
  ["Заработай 1 XP в тестах",1,"/daily"],
  ["Набери 5 XP в тестах",5,"/challenges"],
  ["Получи XP по двум предметам",2,"/challenges"]
];

function Season({season,busy,update}){
  const {levels,points,last,daily}=season;
  useEffect(()=>{if(location.hash==="#season")document.getElementById("season")?.scrollIntoView()},[]);
  const level=levels.filter(row=>row.goal<=points).length;
  const next=levels[level];
  const month=new Date(last+"T12:00:00Z").toLocaleDateString("ru-RU",{day:"numeric",month:"long",year:"numeric",timeZone:"UTC"});
  const [notice,setNotice]=useState("");
  return <section className="season-pass" id="season">
    <div className="season-head">
      <div><small>СЕЗОННЫЙ ПРОПУСК</small><h2>Звёздный путь</h2>
        <p>По {month} включительно</p></div>
      <svg viewBox="0 0 80 60" aria-hidden="true"><Hull model={level<3?"comet":"zenith"}/></svg>
    </div>
    <strong>Уровень {level} из {levels.length} · Очки {points}</strong>
    <progress aria-label="Прогресс сезона" value={Math.min(points,levels.at(-1).goal)} max={levels.at(-1).goal}/>
    <p>{next?"До следующего уровня — "+(next.goal-points)+" очк.":"Все уровни открыты!"}</p>
    <h3>Ежедневные миссии</h3>
    <p>Каждая миссия даёт 1 очко автоматически. Новый день начинается в полночь по Душанбе.</p>
    {objectives.map(([title,goal,path],i)=><Link key={title} to={path} className="season-objective">
      <span>{title}</span><b>{daily[i]>=goal?"✓":daily[i]+" / "+goal+" →"}</b>
    </Link>)}
    <h3>Награды сезона</h3>
    <div className="season-levels">{levels.map(({goal,reward,claimed,action},i)=>{
      const ship=typeof reward==="string";
      const label=ship?titles[reward]:reward+" ✦";
      const ready=points>=goal&&!claimed;
      return <div className="season-reward" data-ready={ready} key={action}>
        <small>Ур. {i+1} · {goal} очк.</small>
        {ship?<svg viewBox="0 0 80 60" aria-hidden="true"><Hull model={reward}/></svg>:<span aria-hidden="true">✦</span>}
        <strong>{label}</strong>
        {ready?<button type="button" disabled={busy} aria-label={"Забрать "+label} onClick={async()=>{
          if(await update(action))setNotice(ship?"Корабль «"+label+"» доступен в ангаре.":"Получено "+label);
        }}>Забрать</button>:<small>{claimed?"✓ Получено":"Закрыто"}</small>}
      </div>;
    })}</div>
    <strong role="status">{notice}</strong>
    <p>Забери награды до конца месяца. Корабли останутся в ангаре. В новом сезоне вместо каждого уже полученного корабля доступно 40 монет.</p>
  </section>;
}
