import {useEffect,useState} from "react";
import {Link} from "react-router-dom";
import {api} from "../api/client";
import {District,Surface,land} from "./Architect";
import "./atlas.css";

const endpoint="/orbit/?atlas=1";
export default function Atlas(){
 const [rows,set]=useState(null),[error,warn]=useState(false),[busy,wait]=useState(false);
 const [q,search]=useState(""),[filter,choose]=useState(""),[limit,show]=useState(12);
 useEffect(()=>{
   const c=new AbortController();
   api(endpoint,{signal:c.signal}).then(r=>set(r.planets)).catch(()=>{if(!c.signal.aborted)warn(true)});
   return ()=>c.abort();
 },[]);
 async function refresh(row){
   wait(true);
   warn(false);
   try{
     const r=await api(endpoint,row?{method:"POST",body:{action:"atlas_star",room:row.room,enabled:!row.starred}}:{});
     set(r.planets);
   }catch{warn(true)}
   finally{wait(false)}
 }
 const found=(rows||[]).filter(({name,design:d,starred})=>
   (!filter||(filter==="star"?starred:filter==="built"?!!d:d?.terrain===filter))&&
   [name,d?.city,d?.world].some(s=>s?.toLowerCase().includes(q.trim().toLowerCase()))
 ).sort((a,b)=>Number(b.starred)-Number(a.starred)||Number(!!b.design)-Number(!!a.design)||a.name.localeCompare(b.name));
 return <section className="atlas44">
  <nav><Link to="/orbit/economy">Торговля</Link><Link to="/orbit#architect">← Мой город</Link><Link to="/friends">Друзья</Link></nav>
  <h1>Атлас друзей</h1>
  <p>Загляни в города друзей. Отмеченные звёздочкой планеты будут первыми в списке.</p>
  <div className="filters44">
   <input type="search" aria-label="Поиск по атласу" placeholder="Друг, город или планета" value={q} onChange={e=>{search(e.target.value);show(12)}}/>
   <select aria-label="Показать планеты" value={filter} onChange={e=>{choose(e.target.value);show(12)}}>
    <option value="">Все планеты</option><option value="star">★ Избранное</option><option value="built">С городами</option>
    {Object.entries(land).map(([k,v])=><option key={k} value={k}>{v[0]}</option>)}
   </select>
   <button disabled={busy} onClick={()=>refresh()}>Обновить</button>
  </div>
  {error?<p role="alert">Не удалось синхронизировать атлас. Нажми «Обновить».</p>:!rows?<p>Ищем планеты…</p>:!rows.length?<p>Здесь появятся планеты твоих друзей. <Link to="/friends">Найти друзей →</Link></p>:<p role="status">{found.length?"Найдено планет · "+found.length:"Совпадений нет. Измени поиск или фильтр."}</p>}
  <div className="worlds44">{found.slice(0,limit).map(row=>{
    const {room,name,design:d,starred}=row;
    return <article key={room} style={{"--tint":d?land[d.terrain][1]:"#8771df"}}>
     <header><strong>{name}</strong><button disabled={busy} aria-label={"Избранное · "+name} aria-pressed={starred} onClick={()=>refresh(row)}>{starred?"★":"☆"}</button></header>
     <Link to={"/orbit/visit/"+room}>
      <div className="scene44" aria-hidden="true"><div className="moon44">{d&&<Surface design={d}/>}</div>{d&&<District d={d}/>}</div>
      <h2>{d?.city||"Планета "+name}</h2>
      <span>{d?d.world+" · "+land[d.terrain][0]+" · "+(d.night?"Ночь":"День"):"Город пока не построен"}</span>
      <b>В гости →</b>
     </Link>
    </article>
  })}</div>
  {found.length>limit&&<button onClick={()=>show(limit+12)}>Показать ещё</button>}
 </section>
}