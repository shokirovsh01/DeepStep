import {documentFor} from "./siteDocument";
import {studioZip} from "./studioZip";
import Hosting from "./Hosting";
import Versions from "./Versions.jsx";
import {useVersions} from "./useVersions";
import CodeInput from "./CodeInput";
import {useEffect,useRef,useState} from "react";
import "./studio.css";

const starter=[
 {name:"index.html",code:'<main>\n  <small>DEEPSTEP / 01</small>\n  <h1>Привет, космос!</h1>\n  <button>Запустить ракету</button>\n  <p>🚀</p>\n</main>'},
 {name:"style.css",code:`body {
  margin: 0;
  background: radial-gradient(ellipse at bottom, #533b90, #10142e);
  color: white;
  font: 16px system-ui;
  text-align: center;
  min-height: 100vh;
}
main { padding: 50px 12px; }
small { letter-spacing: 4px; color: #9eedff; }
button {
  background: #99f4df;
  border: none;
  padding: 12px 20px;
  border-radius: 24px;
  cursor: pointer;
}
p { font-size: 48px; transition: transform 1s; }
.fly { transform: translate(60px,-130px); }`},
 {name:"app.js",code:`document.querySelector("button").onclick = () => {
  document.querySelector("p").classList.toggle("fly");
  console.log("Орбита изменена");
};`}
];

function read(key){
 try{
   const files=JSON.parse(localStorage.getItem(key));
   if(Array.isArray(files)&&files[0]?.name==="index.html"&&files.every(f=>typeof f.code==="string"&&typeof f.name==="string"))return files;
 }catch{/* Local storage may be unavailable. */}
 return starter;
}

export default function Studio({storage}){
 const [files,update]=useState(()=>read(storage));
 const [index,select]=useState(0);
 const [preview,render]=useState(null);
 const [live,toggle]=useState(false);
 const [output,log]=useState([]);
 const [notice,say]=useState("");
 const frame=useRef(null);
 const file=files[index];
 const history=useVersions(storage+":web");
 function save(next){
   update(next);
   try{localStorage.setItem(storage,JSON.stringify(next));say("Сохранено на устройстве")}
   catch{say("Не удалось сохранить. Скачай ZIP до выхода.")}
 }
 useEffect(()=>{
   function receive(e){
     if(frame.current&&e.source===frame.current.contentWindow&&typeof e.data?.studio==="string")
       log(prev=>[...prev.slice(-79),e.data.studio.slice(0,800)]);
   }
   window.addEventListener("message",receive);
   return ()=>window.removeEventListener("message",receive);
 },[]);
 function run(snapshot){
   history.record(snapshot,file.name,"Предпросмотр");
   previewFiles(snapshot);
 }
 function previewFiles(snapshot){
   log([]);
   render(prev=>({version:(prev?.version||0)+1,html:documentFor(snapshot)}));
 }
 useEffect(()=>{
   if(!live)return;
   const id=setTimeout(()=>previewFiles(files),500);
   return ()=>clearTimeout(id);
 },[files,live]);
 function add(){
   const name=prompt("Имя файла CSS или JS, например theme.css")?.trim();
   if(!name)return;
   if(!/^[a-zA-Z0-9_-]{1,45}\.(css|js)$/.test(name)||files.some(f=>f.name.toLowerCase()===name.toLowerCase()))return say("Выбери уникальное имя с расширением .css или .js");
   save([...files,{name,code:""}]);select(files.length);
 }
 function download(){
  try{
   const link=document.createElement("a");
   link.href=URL.createObjectURL(new Blob([studioZip(files)],{type:"application/zip"}));
   link.download="DeepStep.zip";link.click();setTimeout(()=>URL.revokeObjectURL(link.href),10000);
   say("Распакуй DeepStep.zip и открой index.html");
  }catch(e){say(e.message||"Не удалось создать ZIP")}
 }
 return <section className="ds-studio">
  <header><h2>Веб-мастерская</h2><button className="go" onClick={()=>run(files)}>▶ Запустить</button>
   <button disabled={!preview&&!live} onClick={()=>{render(null);toggle(false);log([])}}>Стоп</button>
   <label><input type="checkbox" checked={live} onChange={e=>toggle(e.target.checked)}/> Автозапуск</label>
   <button onClick={download}>Скачать ZIP</button></header>
  <p>CSS и JavaScript подключаются по порядку вкладок. Пиши HTML для тела страницы. Внешние ресурсы отключены.</p>
  <Hosting files={files} restore={next=>{toggle(false);render(null);log([]);select(0);save(next)}}/>
  <nav aria-label="Файлы проекта">{files.map((f,i)=><button key={f.name} aria-pressed={index===i} onClick={()=>select(i)}>{f.name}</button>)}<button onClick={add}>+ Файл</button></nav>
  <Versions history={history} files={files} active={file.name}
    lang={file.name.endsWith(".js")?"javascript":file.name.split(".").pop()}
    replace={code=>save(files.map((f,i)=>i===index?{...f,code}:f))}
    restore={row=>{toggle(false);render(null);log([]);save(row.files);select(row.files.findIndex(f=>f.name===row.active))}}/>
  <div className="studio-split">
   <div><CodeInput key={file.name} lang={file.name.endsWith(".js")?"javascript":file.name.split(".").pop()} aria-label={file.name} spellCheck={false} value={file.code} onChange={e=>save(files.map((f,i)=>i===index?{...f,code:e.target.value}:f))}
     onKeyDown={e=>{if(e.key==="Enter"&&(e.ctrlKey||e.metaKey)){e.preventDefault();run(files)}}}/>
    <footer><small role="status">{notice||"Ctrl + Enter · запуск"}</small>
    {index>0&&<button onClick={()=>{if(confirm("Удалить "+file.name+"?")){save(files.filter((_,i)=>i!==index));select(0)}}}>Удалить файл</button>}</footer></div>
   <div>{preview?<iframe key={preview.version} ref={frame} title="Предпросмотр" sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={preview.html}/>:<div className="studio-idle"><span>✦</span>Запусти код, чтобы увидеть страницу</div>}</div>
  </div>
  <details open={output.length>0}><summary>Консоль · {output.length}</summary><pre>{output.join("\n")}</pre></details>
 </section>
}