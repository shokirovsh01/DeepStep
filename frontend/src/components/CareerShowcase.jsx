import {useState,useEffect} from "react";
import {api} from "../api/client";
import {useI18n} from "../context/useI18n";
import "../pages/career.css";

export function Projects({items,controls}){
 return items.map(p=><article className="career-card" key={p.id}>
  <small>{p.language}</small><h3>{p.title}</h3>
  <p style={{whiteSpace:"pre-wrap"}}>{p.summary}</p>
  {p.url && <a href={p.url} target="_blank" rel="noopener noreferrer">Открыть проект ↗</a>}
  {p.source && <details><summary>Исходный код</summary><pre>{p.source}</pre></details>}
  {controls?.(p)}
 </article>);
}

export default function CareerShowcase({username}){
 const {t}=useI18n();
 const [data,set]=useState(null);
 useEffect(()=>{
  let seq=0;
  async function refresh(){
   const id=++seq;
   try{
    const value=await api("/profiles/"+encodeURIComponent(username)+"/showcase/",{cache:"no-store"});
    if(id===seq)set(value);
   }catch{if(id===seq)set(null)}
  }
  refresh();
  window.addEventListener("focus",refresh);
  return ()=>{seq++;window.removeEventListener("focus",refresh)};
 },[username]);
 if(!data||(!data.projects.length&&!data.awards.length))return null;
 return <section className="career"><h2>Проекты и достижения</h2>
  <div className="career-row">{data.awards.map(code=><span key={code}>★ {t("titles."+code)}</span>)}</div>
  <Projects items={data.projects}/>
 </section>;
}
