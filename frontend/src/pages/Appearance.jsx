import {useState} from "react";
import {Link} from "react-router-dom";
import {useLook,baseLook} from "./usePrefs";
import {useAuth} from "../context/useAuth";
import {mediaUrl} from "../api/client";
import Loading from "../components/Loading";

const fields=[
 ["palette","Палитра",{classic:"Галактика",lagoon:"Бирюзовая лагуна",amber:"Закат",rose:"Сакура",ice:"Полярное сияние"}],
 ["frame","Рамка аватара",{orbit:"Орбита",prism:"Спектр",solar:"Солнце",none:"Без рамки"}],
 ["light","Освещение",{soft:"Мягкое",bright:"Сияние",flat:"Без подсветки"}],
 ["transition","Переходы",{fade:"Проявление",slide:"Подъём",none:"Без переходов"}],
 ["motion","Движение",{full:"Полное",calm:"Спокойное",off:"Минимальное"}],
 ["holiday","Праздник",{none:"Обычный день",winter:"Новый год",spring:"Весеннее цветение",festival:"Звёздный фестиваль"}],
 ["cursor","Курсор мыши",{native:"Системный",star:"Звезда",ship:"Корабль"}]
];
export default function Appearance(){
 const {user}=useAuth();
 const {look,update}=useLook();
 const [preview,show]=useState(false);
 return <article id="design">
   <h2>Оформление</h2>
   <div className="live33 preview33">
    <img className="portrait33" alt="" src={user?.avatar?mediaUrl(user.avatar):"/app-192.png"}/>
    <div><strong>{user?.username||"DeepStep"}</strong><br/>{user?.xp??0} XP</div>
    <Link to="/profile">К профилю →</Link>
   </div>
   <label className="ds-motion">
    <input type="checkbox" checked={look.forceMotion} onChange={e=>update({forceMotion:e.target.checked})}/>
    <span><strong>Все анимации</strong><small>Разрешить полёт и эффекты даже при уменьшенном движении на устройстве. Выключи, чтобы снова учитывать настройки системы.</small></span>
   </label>
   <div className="fields33">{fields.map(([key,name,options])=><label key={key}>{name}
     <select data-setting={key} value={look[key]} disabled={look.lite&&["motion","cursor","transition","light"].includes(key)}
       onChange={e=>update({[key]:e.target.value})}>
       {Object.entries(options).map(([v,label])=><option key={v} value={v}>{label}</option>)}
     </select>
   </label>)}</div>
   <label><input type="checkbox" checked={look.lite} onChange={e=>update({lite:e.target.checked})}/> Лёгкий режим</label>
   <p>Лёгкий режим заменяет полёт картой, убирает декоративные эффекты и сохраняет твои настройки для возврата. Минимальное движение тоже открывает карту.</p>
   <div className="row24"><Link to="/galaxy">Открыть галактику →</Link>
     <button aria-expanded={preview} onClick={()=>show(!preview)}>Экран загрузки</button>
     <button onClick={()=>update(baseLook)}>Сбросить оформление</button></div>
   {preview&&<Loading/>}
 </article>;
}
