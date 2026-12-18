import {SocketLab, QueueLab} from "./NetworkLabs";
import OrmLab from "./OrmLab";
import {useEffect,useRef,useState} from "react";
import {Link} from "react-router-dom";
import {useAuth} from "../context/useAuth";
import CodeInput from "./CodeInput";
import {initial,terminal,instrument,rest,tasks} from "./devEngine";
import {download} from "./materialExport";
import "./devLab.css";

async function python(code){
 const {runBrowserPython}=await import("../sandbox/pythonBrowser");
 const r=await runBrowserPython(code);
 if(r.status==="timeout")throw Error("Время выполнения истекло");
 return r;
}
const tabs=["Отладчик","Git","Linux","Конструктор БД","REST API","Docker","Процессор","Задача дня","Сложность","Django","Django ORM","WebSocket","Celery и Redis"];
const examples={
 Git:["git init","git status","git add .","git commit -m start","git log","git show 1"],
 Linux:["pwd","ls","mkdir lessons","cd lessons","touch notes","echo hello > notes","cat notes","cd .."],
 Docker:["cat Dockerfile","docker build -t demo .","docker images","docker run demo","docker ps -a","docker logs 1"]
};
function Shell({tool}){
 const [s,update]=useState(initial);
 const [cmd,type]=useState("");
 const [log,output]=useState([]);
 const [busy,lock]=useState(false);
 const [file,pick]=useState("/main.py");

 async function execute(line){
   if(busy||!line.trim())return;
   if(/^(clear|cls)$/i.test(line.trim())){
     output([]);type("");return;
   }
   const prefix=s.cwd+" $ "+line+"\n";
   let text;
   lock(true);type("");
   try{
     const copy=window.structuredClone?structuredClone(s):JSON.parse(JSON.stringify(s));
     text=terminal(copy,line);
     if(typeof text==="object"){
       const container=copy.containers[text.id];
       try{
         const result=await python(text.code);
         container.log=result.stdout+result.stderr;
         container.state=result.status==="success"?"Exited (0)":"Exited (1)";
       }catch(e){container.state="Ошибка";container.log=e.message}
       text="Контейнер "+text.id+" · "+container.state+"\n"+container.log;
     }
     update(copy);
   }catch(e){text="Ошибка · "+e.message}
   output(old=>[prefix+text,...old].slice(0,20));lock(false);
 }
 return <>
   <p>Симулятор · файлы общие для Linux, Git и Docker до закрытия лаборатории. Команды из примеров выполняются по нажатию.</p>
   <div className="flex flex-wrap gap-2">{examples[tool]?.map(c=><button disabled={busy} key={c} onClick={()=>execute(c)}>{c}</button>)}</div>
   <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();execute(cmd)}}>
     <input className="min-w-0 flex-1" value={cmd} onChange={e=>type(e.target.value)} placeholder={s.cwd+" $"} aria-label="Команда" onKeyDown={e=>{
       if(e.ctrlKey&&e.code==="KeyL"&&!busy){e.preventDefault();output([])}
     }} maxLength={500}/>
     <button disabled={busy}>Выполнить</button>
     <button type="button" disabled={busy||!log.length} title="clear / cls" onClick={e=>{
       output([]);e.currentTarget.form.querySelector("input").focus();
     }}>Очистить</button>
   </form>
   <pre role="log">{log.join("\n\n")||"Выбери пример или введи команду"}</pre>
   <label>Файл <select value={file} onChange={e=>pick(e.target.value)}>{Object.keys(s.files).map(f=><option key={f}>{f}</option>)}</select></label>
   <textarea aria-label="Содержимое файла" rows={5} disabled={busy} value={s.files[file]} maxLength={5000} onChange={e=>update({...s,files:{...s.files,[file]:e.target.value}})}/>
   {tool==="Docker"&&<p>Учебная сборка сохраняет снимок main.py. Запуск выполняет его в MicroPython без настоящего Docker. После изменения кода пересобери образ.</p>}
   {tool==="Git"&&<p>Измени файл после git add и сравни git status со снимком в git show 1.</p>}
 </>;
}

function PythonTool({daily,account}){
 const [today]=useState(()=>new Date().toISOString().slice(0,10));
 const [title,task,cases]=tasks[Math.floor(Date.parse(today)/86400000)%tasks.length];
 const storage="ds:daily:"+account+":"+today;
 const [done,mark]=useState(()=>{try{return localStorage.getItem(storage)==="1"}catch{return false}});
 const [source,edit]=useState(daily?"def solve(n):\n    return 0":"total = 0\nfor i in range(4):\n    total += i\nprint(total)");
 const [busy,lock]=useState(false);
 const [output,show]=useState("");
 const [frames,trace]=useState([]);
 const [pos,step]=useState(0);
 const [stop,point]=useState(3);
 async function run(){
   lock(true);show("");trace([]);step(0);
   try{
     if(daily){
       const code=source+"\nprint('@@CHECK', "+cases.map(([n])=>"solve("+n+")").join(", ")+")";
       const result=await python(code);
       if(result.status!=="success")throw Error(result.stderr||"Ошибка запуска");
       const answers=result.stdout.split("@@CHECK ").at(-1).trim().split(/\s+/);
       const ok=cases.every(([,v],i)=>answers[i]===String(v))&&answers.length===cases.length;
       show((ok?"Все тесты пройдены":"Есть ошибки")+"\n"+cases.map(([n,v],i)=>"solve("+n+") → "+answers[i]+" · ожидалось "+v).join("\n"));
       if(ok){mark(true);try{localStorage.setItem(storage,"1")}catch{/* session */}}
     }else{
       const r=await python(instrument(source));
       const steps=[],printed=[];
       for(const line of r.stdout.split("\n")){
         const m=line.match(/^@@DS (\d+) (.*)$/);
         if(m)steps.push({line:Number(m[1]),scope:m[2],output:printed.join("\n")});
         else printed.push(line);
       }
       trace(steps);
       show(r.stderr||(steps.at(-1)?.line!==0?"Трассировка прервана или вывод слишком длинный":""));
     }
   }catch(e){show(e.message)}
   finally{lock(false)}
 }
 const frame=frames[pos];
 const next=frames.findIndex((f,i)=>i>pos&&f.line===Number(stop));
 return <>
   {daily?<><h3>{title} · {today} UTC {done&&"✓"}</h3><p>{task} Напиши функцию solve(n). Прогресс хранится на этом устройстве.</p></>:
    <p>Пошаговая запись MicroPython. Команда выполняется целиком, затем можно изучить переменные перед каждой строкой. Пиши по одной инструкции на строку.</p>}
   <CodeInput lang="python" aria-label="Python" disabled={busy} value={source} rows={7} maxLength={4500} onChange={e=>{edit(e.target.value);trace([]);show("")}}/>
   <button onClick={run} disabled={busy||!source.trim()}>{busy?"Выполнение…":daily?"Проверить решение":"Записать шаги"}</button>
   {frame&&<>
     <div className="flex flex-wrap items-center gap-2">
       <button disabled={!pos} onClick={()=>step(pos-1)}>Назад</button>
       <button disabled={pos===frames.length-1} onClick={()=>step(pos+1)}>Шаг →</button>
       <label>Строка <input type="number" min="1" value={stop} onChange={e=>point(e.target.value)}/></label>
       <button disabled={next<0} onClick={()=>step(next)}>До точки</button>
     </div>
     <pre>{(pos+1)+" / "+frames.length+" · "+(frame.line?frame.line+" → "+source.split("\n")[frame.line-1]:"Конец")+"\nПеременные: "+frame.scope+"\nВывод: "+frame.output}</pre>
   </>}
   {output&&<pre role="status">{output}</pre>}
 </>;
}

function ApiLab(){
 const [items,set]=useState([{id:1,name:"Mars"}]);
 const counter=useRef(2);
 const [verb,method]=useState("GET"),[path,url]=useState("/items"),[body,edit]=useState('{"name":"Venus"}'),[result,show]=useState("");
 return <>
   <p>Локальный API · /items для коллекции, /items/1 для записи. У каждого объекта обязательно поле name.</p>
   <select aria-label="HTTP" value={verb} onChange={e=>method(e.target.value)}>{["GET","POST","PUT","PATCH","DELETE"].map(v=><option key={v}>{v}</option>)}</select>
   <input aria-label="Путь" value={path} onChange={e=>url(e.target.value)}/>
   <textarea aria-label="JSON" value={body} rows={4} onChange={e=>edit(e.target.value)} maxLength={4000}/>
   <button onClick={()=>{
     const [status,data,next]=rest(items,verb,path,body,counter.current);
     if(next)set(next);if(status===201)counter.current++;
     show("HTTP "+status+"\n"+(data===null?"":JSON.stringify(data,null,2)));
   }}>Отправить</button>
   <pre role="status">{result||"Нет запросов"}{"\nЗаписей: "+items.length}</pre>
 </>;
}
const types={TEXT:"TextField",INTEGER:"IntegerField",REAL:"FloatField",BLOB:"BinaryField"};
const valid=s=>/^[A-Za-z][A-Za-z0-9_]{0,40}$/.test(s)&&!s.includes("__")&&!s.endsWith("_")&&!/^(class|def|if|else|as|import|return|for|while|try|except|finally|with|raise|in|and|or|not|is|from|lambda|yield|async|await|global|nonlocal|pass|continue|break|assert|del|elif|False|True|None|pk|objects|save|delete|Meta|clean|models|id)$/.test(s);
function Builder({django}){
 const [schema,set]=useState([{name:"Planet",fields:[{name:"name",type:"TEXT"}]},{name:"Moon",fields:[{name:"planet",type:"@Planet"},{name:"radius",type:"INTEGER"}]}]);
 const [title,type]=useState("");
 const [table,pick]=useState(1);
 const [message,say]=useState("");
 const worker=useRef(null);
 useEffect(()=>()=>worker.current?.terminate(),[]);
 const current=schema[table];
 const ok=schema.every(t=>t.fields.every(f=>valid(f.name)&&!t.fields.some(g=>g!==f&&(g.name.toLowerCase()===f.name.toLowerCase()||g.type.startsWith("@")&&g.name+"_id"===f.name))));
 const sql=schema.map(t=>'CREATE TABLE "' + t.name + '" (\n  "id" INTEGER PRIMARY KEY'+t.fields.map(f=>',\n  "'+f.name+'" '+(f.type.startsWith("@")?'INTEGER REFERENCES "' + f.type.slice(1)+'"("id")':f.type)).join("")+'\n);').join("\n\n");
 const models="from django.db import models\n\n"+schema.map(t=>"class "+t.name+"(models.Model):\n"+(t.fields.map(f=>"    "+f.name+" = models."+(f.type.startsWith("@")?'ForeignKey("'+f.type.slice(1)+'", on_delete=models.CASCADE, related_name="+", db_column="'+f.name+'")':types[f.type]+"()")).join("\n")||"    pass")+'\n\n    class Meta:\n        db_table = "' +t.name+'"').join("\n\n");
 function update(fields){
   say("");set(schema.map(t=>t===current?{...t,fields}:t));
 }
 function test(){
   worker.current?.terminate();
   const w=new Worker(new URL("./freeSqlWorker.js",import.meta.url),{type:"module"});
   worker.current=w;say("Проверка…");
   w.onmessage=({data})=>{say(data.error||data.schema.map(t=>t.name+" · "+t.columns.join(", ")+" "+t.links.join(", ")).join("\n"));w.terminate()};
   w.onerror=()=>{say("SQLite недоступен");w.terminate()};
   w.postMessage(sql);
 }
 return <>
   <p>Одна схема для SQLite и Django. Выбери таблицу для редактирования. Поле id создаётся автоматически.</p>
   <div className="flex gap-2 flex-wrap">{schema.map((t,i)=><button key={t.name} aria-pressed={i===table} onClick={()=>pick(i)}>{t.name}</button>)}</div>
   <div className="flex flex-wrap gap-2"><input placeholder="Новая модель" value={title} onChange={e=>type(e.target.value)}/>
    <button onClick={()=>{
      if(!valid(title)||title.toLowerCase().startsWith("sqlite_")||!(/^[A-Z]/.test(title))||schema.some(t=>t.name.toLowerCase()===title.toLowerCase()))return say("Нужно уникальное имя с заглавной латинской буквы.");
      set([...schema,{name:title,fields:[]}]);pick(schema.length);type("");say("");
    }}>Добавить таблицу</button>
    <button disabled={schema.length===1||schema.some(t=>t!==current&&t.fields.some(f=>f.type==="@"+current.name))}
      onClick={()=>{
        if(!window.confirm("Убрать таблицу "+current.name+" из схемы?"))return;
        set(schema.filter(t=>t!==current));pick(0);say("");
      }}>Убрать таблицу</button></div>
   <small>Для своей схемы добавь таблицу, затем убери примеры. Сначала удали зависимые таблицы или ссылки на них.</small>
   {current.fields.map((f,i)=><div className="flex flex-wrap gap-2" key={i}>
     <input aria-label={"Поле "+(i+1)} value={f.name} onChange={e=>update(current.fields.map(g=>f===g?{...g,name:e.target.value}:g))}/>
     <select aria-label={"Тип "+(i+1)} value={f.type} onChange={e=>update(current.fields.map(g=>f===g?{...g,type:e.target.value}:g))}>
       {Object.keys(types).map(t=><option key={t}>{t}</option>)}
       {schema.map(t=><option key={t.name} value={"@"+t.name}>→ {t.name}</option>)}
     </select>
     <button aria-label="Убрать поле" onClick={()=>update(current.fields.filter(g=>g!==f))}>×</button>
   </div>)}
   <button onClick={()=>update([...current.fields,{name:"",type:"TEXT"}])}>＋ Поле</button>
   {ok?<><pre>{django?models:sql}</pre>
     <div className="flex flex-wrap gap-2">
       <button onClick={test}>Проверить схему в SQLite</button>
       <button onClick={()=>download(new Blob([django?models:sql],{type:"text/plain"}),django?"models.py":"schema.sql")}>Скачать {django?"models.py":"schema.sql"}</button>
     </div></>:<p role="alert">Проверь имена полей. Используй уникальные латинские имена без пробелов и служебных слов.</p>}
   {django&&<p>Помести models.py в установленное учебное приложение Django. Для создания таблиц выполни makemigrations и migrate в учебном проекте.</p>}
   {message&&<pre role="status">{message}</pre>}
 </>;
}

function Cpu(){
 const [text,edit]=useState("LOAD 5\nADD 7\nSTORE 0\nLOAD 3\nMUL 4\nHALT");
 const start={pc:0,acc:0,ram:[0,0,0,0],end:false};
 const [s,set]=useState(start),[error,say]=useState("");
 const lines=text.trim().split("\n");
 function tick(){
   const line=lines[s.pc]?.trim()||"";
   if(!/^(HALT|(LOAD|ADD|SUB|MUL) -?\d+|(STORE|READ) [0-3])$/.test(line))return say("Строка "+(s.pc+1)+": проверь команду и аргумент.");
   const [op,arg]=line.split(" "),n=Number(arg);
   const ram=[...s.ram];
   if(op==="STORE")ram[n]=s.acc;
   const acc=({LOAD:n,ADD:s.acc+n,SUB:s.acc-n,MUL:s.acc*n,READ:ram[n]})[op]??s.acc;
   if(!Number.isSafeInteger(acc))return say("Переполнение регистра");
   set({acc,ram,pc:s.pc+1,end:op==="HALT"});
 }
 return <>
   <p>LOAD загружает число, ADD, SUB и MUL меняют аккумулятор. STORE и READ работают с адресами 0–3. Заверши программу командой HALT.</p>
   <textarea rows={7} aria-label="Программа" value={text} onChange={e=>{edit(e.target.value);set(start);say("")}}/>
   <div className="lab-cells">{["PC · "+s.pc,"ACC · "+s.acc,...s.ram.map((v,i)=>"RAM["+i+"] · "+v)].map(x=><b key={x}>{x}</b>)}</div>
   <pre role="status">{error||(s.end?"Остановлен":"→ "+(lines[s.pc]||"Нет команды"))}</pre>
   <button disabled={s.end} onClick={tick}>Шаг процессора</button> <button onClick={()=>{set(start);say("")}}>Сброс</button>
 </>;
}

function Complexity(){
 const [n,size]=useState(16);
 const rows=[["Индекс","O(1)",1],["Бинарный поиск","O(log n)",Math.floor(Math.log2(n))+1],["Перебор","O(n)",n],["Все пары","O(n²)",n*n]];
 return <>
   <label>Размер массива · {n}<input className="w-full" type="range" min={2} max={256} value={n} onChange={e=>size(+e.target.value)}/></label>
   {rows.map(([name,cost,count])=><div key={cost}><strong>{name} · {cost}</strong> — {count}
     <div className="rounded-full bg-indigo-400/20"><div className="h-3 rounded-full bg-teal-400" style={{width:100*Math.log2(count+1)/Math.log2(n*n+1)+"%"}}/></div>
   </div>)}
   <p>Показано число операций в примерах, а не время. Шкала логарифмическая. При удвоении n двойной цикл выполнит в четыре раза больше шагов.</p>
 </>;
}

export default function DevLab(){
 const {user}=useAuth();
 const [tab,open]=useState(0);
 const tool=tabs[tab];
 return <section className="dev-lab">
   <header><Link to="/sandbox">← Песочница</Link> · <Link to="/pro-lab">Программирование PRO →</Link><h1>Практика разработки</h1>
     <p>Запускай примеры в браузере. Рабочие файлы и схемы хранятся до ухода со страницы.</p></header>
   <nav>{tabs.map((t,i)=><button key={t} aria-pressed={i===tab} onClick={()=>open(i)}>{t}</button>)}</nav>
   <article><h2>{tool}</h2>
     <div hidden={!examples[tool]}><Shell tool={tool}/></div>
     <div hidden={tab!==0}><PythonTool/></div>
     <div hidden={tab!==7}><PythonTool key={user?.username||"guest"} daily account={user?.username||"guest"}/></div>
     <div hidden={tab!==3&&tab!==9}><Builder django={tab===9}/></div>
     <div hidden={tab!==4}><ApiLab/></div>
     <div hidden={tab!==6}><Cpu/></div>
     {tab===8&&<Complexity/>}
     {tab===10&&<OrmLab/>}
     {tab===11&&<SocketLab/>}
     {tab===12&&<QueueLab/>}
   </article>
 </section>;
}
