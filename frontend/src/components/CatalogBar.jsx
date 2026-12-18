import {useNavigate} from "react-router-dom";
import {useI18n} from "../context/useI18n";

const labels={
 ru:["Найти игру","Найти инструмент","Все","Случайная игра","Ничего не найдено","Сбросить"],
 en:["Find a game","Find a tool","All","Random game","No matches","Reset"],
 tg:["Ҷустуҷӯи бозӣ","Ҷустуҷӯи абзор","Ҳама","Бозии тасодуфӣ","Чизе ёфт нашуд","Аз нав"]
};

export default function CatalogBar({query,setQuery,groups=[],active,select,results,total,games}){
 const {lang}=useI18n();
 const navigate=useNavigate();
 const [game,tool,all,random,empty,reset]=labels[lang]||labels.ru;
 const title=games?game:tool;
 return <div className="catalog-bar">
   <div className="catalog-search">
     <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
     <input type="search" value={query} onChange={e=>setQuery(e.target.value)} aria-label={title} placeholder={title}/>
     <output>{results} / {total}</output>
   </div>
   {games&&<button className="catalog-dice" disabled={!results} onClick={()=>navigate("/games/"+games[Math.floor(Math.random()*results)].id)}>⚄ {random}</button>}
   {groups.length>0&&<div className="catalog-tags">
     {[[null,all],...groups].map(([id,label])=><button key={id||"all"} aria-pressed={id===active} onClick={()=>select(id)}>{label}</button>)}
   </div>}
   {!results&&<div className="catalog-empty">{empty} <button onClick={()=>{setQuery("");select?.(null)}}>{reset}</button></div>}
 </div>;
}
