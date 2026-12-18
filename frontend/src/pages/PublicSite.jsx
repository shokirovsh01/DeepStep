import {useEffect,useState} from "react";
import {documentFor} from "./siteDocument";
import "./hosting.css";

export default function PublicSite({id}){
 const [site,set]=useState(null),[error,warn]=useState("");
 const [version,restart]=useState(0);
 useEffect(()=>{
  const controller=new AbortController();
  fetch("/api/v1/sites/"+id+"/",{credentials:"omit",cache:"no-store",signal:controller.signal})
   .then(async res=>{
    if(!res.ok)throw Error(res.status===404?"Проект снят с публикации или ссылка неверна.":"Сервис временно недоступен.");
    const data=await res.json();
    document.title=data.title+" · DeepStep";
    set({title:data.title,html:documentFor(data.files,false)});
   }).catch(e=>{if(!controller.signal.aborted)warn(e.message)});
  return ()=>controller.abort();
 },[id]);
 return <main className="public41">
   <header><a href="/sandbox#web">DeepStep Studio</a><strong>{site?.title||"Учебный проект"}</strong>
   {site&&<button onClick={()=>restart(n=>n+1)}>Перезапустить</button>}</header>
   <small>Страница пользователя · не вводи пароли и личные данные</small>
   {site?<iframe title={site.title} key={version} sandbox="allow-scripts" referrerPolicy="no-referrer"
    allow="camera 'none'; microphone 'none'; geolocation 'none'; payment 'none'; clipboard-read 'none'; clipboard-write 'none'"
    srcDoc={site.html}/>:<p role="status">{error||"Загрузка проекта…"}</p>}
 </main>;
}