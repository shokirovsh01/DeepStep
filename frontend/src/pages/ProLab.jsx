import {useEffect,useState} from "react";
import {Link} from "react-router-dom";
import {useAuth} from "../context/useAuth";
import {api} from "../api/client";
import CodeInput from "./CodeInput";
import {frames,route,githubPath} from "./proEngine";
import "./devLab.css";
import "./pro.css";

function Trace({memory}){
 const [n,size]=useState(4),[step,go]=useState(0);
 const list=frames(memory?"memory":"recursion",n),frame=list[step];
 return <>
 <label>Значение n · {n} <input type="range" min="0" max="9" value={n} onChange={e=>{size(+e.target.value);go(0)}}/></label>
 {!memory&&<pre>{"def fact(n):\n    return n * fact(n-1) if n else 1"}</pre>}
 <pre>{frame.line}</pre>
 <div className="lab-cells">{frame.rows.map(row=><b key={row}>{row}</b>)}{!frame.rows.length&&"Стек пуст"}</div>
 <p aria-live="polite">{frame.note}</p>
 <nav><button disabled={!step} onClick={()=>go(step-1)}>← Назад</button>
 <button onClick={()=>go((step+1)%list.length)}>{step===list.length-1?"Заново":"Далее →"}</button>
 <span>{step+1} / {list.length}</span></nav></>;
}

function Regex(){
 const [pattern,type]=useState("[A-Z]{2}-[0-9]+"),[text,write]=useState("DS-204, ds-301, XP-42");
 const [ignore,toggle]=useState(false),[result,show]=useState(null);
 useEffect(()=>{
  const worker=new Worker(new URL("./proRegex.worker.js",import.meta.url));
  const timer=setTimeout(()=>{worker.terminate();show({error:"Слишком долгий поиск. Упрости выражение."})},1200);
  worker.onmessage=e=>{clearTimeout(timer);show(e.data);worker.terminate()};
  worker.postMessage({pattern,text,ignore});
  return ()=>{clearTimeout(timer);worker.terminate()};
 },[pattern,text,ignore]);
 return <>
 <p>Найди все три номера рейсов. Попробуй включить поиск без учёта регистра.</p>
 <input aria-label="Шаблон JavaScript" value={pattern} maxLength={256} onChange={e=>type(e.target.value)}/>
 <label><input type="checkbox" checked={ignore} onChange={e=>toggle(e.target.checked)}/> Без учёта регистра</label>
 <textarea aria-label="Текст поиска" value={text} maxLength={8000} onChange={e=>write(e.target.value)}/>
 <pre role="status">{result?.error||(!result?"Поиск…":"Совпадений · "+(result.rows.length>100?"100+":result.rows.length)+"\n"+result.rows.slice(0,100).map(([i,s])=>i+" → "+(s||"∅")).join("\n"))}</pre>
 </>;
}

const sample="def solve(n):\n    return n * n\n\nprint(solve(3))";
function Studio({user}){
 const [code,edit]=useState(sample),[title,name]=useState("Квадрат числа"),[report,show]=useState(""),[busy,lock]=useState(false);
 const [url,address]=useState(""),[list,load]=useState([]),[cases,tests]=useState("0,0\n3,9\n-4,16");
 async function work(action){
  lock(true);show("");
  try{await action()}catch(e){show(e.message||"Не удалось выполнить действие.")}finally{lock(false)}
 }
 async function run(check){
  const {runBrowserPython}=await import("../sandbox/pythonBrowser");
  let source=code;
  if(check){
   const lines=cases.trim().split("\n");
   if(lines.length>20)throw Error("Максимум 20 проверок");
   const pairs=lines.map(line=>{
    if(!/^ *-?\d{1,8} *, *-?\d{1,8} *$/.test(line))throw Error("Нужны пары целых чисел через запятую.");
    return line.split(",").map(Number);
   });
   source+="\n_passed=0\nfor _x,_y in "+JSON.stringify(pairs)+":\n    _v=solve(_x)\n    _passed+=int(_v==_y)\n    print(_x, '✓' if _v==_y else '×', _v, 'ожидалось', _y)\nprint('Пройдено',_passed,'из',"+pairs.length+")";
  }
  const r=await runBrowserPython(source);
  show([r.stdout,r.stderr,r.status==="success"?"Готово":r.status==="timeout"?"Время истекло":"Ошибка запуска"].filter(Boolean).join("\n"));
 }
 async function getFile(){
  let raw;
  try{raw=githubPath(url)}catch{throw Error("Вставь ссылку GitHub на публичный .py в формате /blob/main/main.py")}
  const r=await fetch(raw,{credentials:"omit",redirect:"error",signal:AbortSignal.timeout(9000)});
  if(!r.ok)throw Error("Файл недоступен");
  if(Number(r.headers.get("content-length"))>64000)throw Error("Файл слишком большой");
  replace(await r.text(),raw.split("/").at(-1));
 }
 function replace(source,label){
  if(!source||source.length>16000)throw Error("Нужен файл от 1 до 16 000 символов.");
  if(code.trim()&&code!==sample&&!confirm("Заменить текущий код?"))return;
  edit(source);name(label.slice(0,100));show("Файл открыт. Проверь код перед запуском.");
 }
 async function projects(save){
  const data=await api("/career/",save?{method:"POST",body:{action:"save",project:{title,summary:"Проект Python из мастерской PRO",language:"Python",source:code}}}:{});
  load(data.projects.filter(p=>p.language==="Python"&&p.source));
  show(save?"Приватная копия сохранена в портфолио.":"Список обновлён");
 }
 return <>
 <p>Python · запуск в браузере. Сохрани копию перед уходом со страницы.</p>
 <input aria-label="Название проекта" value={title} maxLength={100} onChange={e=>name(e.target.value)}/>
 <CodeInput lang="python" aria-label="Программа" rows={8} value={code} disabled={busy} maxLength={16000} onChange={e=>{edit(e.target.value);show("")}}/>
 <nav><button disabled={busy} onClick={()=>work(()=>run(false))}>Запустить</button>
 <button disabled={busy} onClick={()=>work(()=>run(true))}>Автотесты</button></nav>
 <pre role="status">{busy?"Выполняю…":report||"Здесь появится результат"}</pre>
 <details><summary>Тестовые данные · solve(n)</summary>
 <p>Вход и ожидаемый ответ через запятую. Каждая пара с новой строки.</p>
 <textarea aria-label="Тестовые данные" value={cases} maxLength={500} onChange={e=>{tests(e.target.value);show("")}}/></details>
 <details><summary>Облачные копии · портфолио</summary>
 {user?<nav><button disabled={busy||!title.trim()||!code.trim()} onClick={()=>work(()=>projects(true))}>Сохранить копию</button>
 <button disabled={busy} onClick={()=>work(()=>projects(false))}>Мои проекты</button>
 {list.map(p=><button key={p.id} disabled={busy} onClick={()=>replace(p.source,p.title)}>{p.title} · №{p.id}</button>)}</nav>:<Link to="/login">Войти для сохранения</Link>}</details>
 <details><summary>Импорт из GitHub</summary>
 <input aria-label="Ссылка GitHub" type="url" placeholder="https://github.com/…/blob/main/file.py" value={url} onChange={e=>address(e.target.value)}/>
 <button disabled={!url||busy} onClick={()=>work(getFile)}>Открыть .py</button></details>
 </>;
}
function Layout(){
 const [blocks,set]=useState([["h2","Мой проект"],["p","Исследуй галактику"],["button","Начать"]]);
 const [color,tint]=useState("#abeada");
 function swap(i,j){
  if(i<0||j<0||i>=blocks.length||j>=blocks.length)return;
  const next=blocks.slice();
  next.splice(j,0,...next.splice(i,1));set(next);
 }
 const html=blocks.map(([tag,text])=>"<"+tag+">"+text.replaceAll("&","&amp;").replaceAll("<","&lt;")+"</"+tag+">").join("\n");
 return <>
 <nav>{[["h2","Заголовок"],["p","Абзац"],["button","Кнопка"]].map(pair=><button key={pair[0]} disabled={blocks.length>=15} onClick={()=>set([...blocks,pair])}>+ {pair[1]}</button>)}
 <label>Фон <input type="color" value={color} onChange={e=>tint(e.target.value)}/></label></nav>
 {blocks.map(([tag,text],i)=><div className="block19" key={i} draggable onDragStart={e=>e.dataTransfer.setData("text/plain",String(i))} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const s=e.dataTransfer.getData("text/plain");if(/^\d+$/.test(s))swap(+s,i)}}>
 <input aria-label={tag+" "+(i+1)} value={text} maxLength={160} onChange={e=>set(blocks.map((b,k)=>i===k?[tag,e.target.value]:b))}/>
 <button disabled={!i} onClick={()=>swap(i,i-1)}>↑</button><button disabled={i===blocks.length-1} onClick={()=>swap(i,i+1)}>↓</button>
 <button aria-label={"Удалить блок "+(i+1)} onClick={()=>set(blocks.filter((_,k)=>i!==k))}>×</button></div>)}
 <iframe title="Предпросмотр интерфейса" sandbox="" srcDoc={'<body style="background:'+color+';font:18px system-ui;padding:14px">'+html}/>
 <textarea readOnly aria-label="HTML" value={'<main style="background:'+color+';font:18px system-ui;padding:14px">\n'+html+'\n</main>'} rows={6}/></>;
}

function ReactLab(){
 const [n,set]=useState(0),[functional,choose]=useState(false);
 function add(){
  if(functional){set(x=>x+1);set(x=>x+1)}
  else{set(n+1);set(n+1)}
 }
 const line=functional?"set(x => x + 1)":"set(n + 1)";
 return <>
 <p>Увеличь счётчик на два за один клик. Сравни две записи обновления состояния.</p>
 <nav>{["Значение","Функция"].map((label,i)=><button key={label} aria-pressed={functional===!!i} onClick={()=>{choose(!!i);set(0)}}>{label}</button>)}</nav>
 <pre>{"const [n, set] = useState(0)\nfunction add() {\n  "+line+"\n  "+line+"\n}"}</pre>
 <nav><button onClick={add}>Вызвать add()</button><button onClick={()=>set(0)}>Сброс</button></nav>
 <strong>n = {n}</strong>
 {!!n&&<p>{functional?"Каждая функция получает результат предыдущей.":"Оба вызова используют одно и то же n из текущего рендера."}</p>}</>;
}

function Fast(){
 const [method,define]=useState("GET"),[actual,send]=useState("GET"),[path,pattern]=useState("/items/{id}"),[request,url]=useState("/items/42");
 const select=(label,m,change)=><select aria-label={label} value={m} onChange={e=>change(e.target.value)}><option>GET</option><option>POST</option></select>;
 return <>
 <p>Симулятор одного маршрута FastAPI. Попробуй получить статусы 404, 405 и 422, затем верни 200.</p>
 <nav>{select("Метод маршрута",method,define)}<input aria-label="Шаблон пути" value={path} onChange={e=>pattern(e.target.value)}/></nav>
 <pre>{'from fastapi import FastAPI\napp = FastAPI()\n\n@app.'+method.toLowerCase()+'('+JSON.stringify(path)+')\ndef item(id: int):\n    return {"id": id}'}</pre>
 <nav>{select("Метод запроса",actual,send)}<input aria-label="Путь запроса" value={request} onChange={e=>url(e.target.value)}/></nav>
 <pre role="status">{route(method,path,request,actual)}</pre></>;
}

const scenarios=[
 ["В main уже работает магазин. Где начать правку скидок?",["В main","В ветке fix/discount"],1,"Отдельная ветка позволяет проверить изменение до слияния."],
 ["Коллега изменил ту же строку. Git сообщает о конфликте.",["Сверить обе версии с коллегой и запустить тесты","Удалить правки коллеги"],0,"Сохрани смысл обеих правок и проверь результат."],
 ["В запросе на слияние упал тест пустой корзины.",["Слить сразу","Исправить ошибку и повторить проверки"],1,"Проверки должны пройти до слияния."],
 ["Проверки прошли, коллега одобрил изменения.",["Слить ветку и проверить магазин","Закрыть запрос без слияния"],0,"После слияния проверь поведение основной ветки."]
];
function Team(){
 const [i,step]=useState(0),[note,say]=useState("");
 const current=scenarios[i];
 return <><progress max={4} value={i}/><h3>{current?.[0]||"Исправление доставлено ✓"}</h3>
 <nav>{current?current[1].map((label,j)=><button key={label} onClick={()=>{
 if(j===current[2]){step(i+1);say("")}else say(current[3]);
 }}>{label}</button>):<button onClick={()=>{step(0);say("")}}>Повторить</button>}</nav><p role="status">{note}</p></>;
}

const tabs=["Python и проекты","Память","Рекурсия","Regex","Интерфейсы","React","FastAPI","Команда"];
export default function ProLab(){
 const {user,loading}=useAuth();
 const [tab,open]=useState(0);
 const [visited,visit]=useState([0]);
 if(loading)return <p>Загрузка мастерской…</p>;
 return <section className="dev-lab pro19">
 <header><Link to="/sandbox">← Песочница</Link><h1>Программирование PRO</h1>
 <p>Переключайся между инструментами свободно. Перед выходом сохрани код или скопируй результат.</p></header>
 <nav>{tabs.map((label,i)=><button key={label} aria-pressed={tab===i} onClick={()=>{open(i);if(!visited.includes(i))visit([...visited,i])}}>{label}</button>)}</nav>
 <article><h2>{tabs[tab]}</h2>
 {visited.map(i=><div key={i} hidden={tab!==i}>{[<Studio key={user?.username||"guest"} user={user}/>,<Trace key="memory" memory/>,<Trace key="stack"/>,<Regex key="regex"/>,<Layout key="layout"/>,<ReactLab key="react"/>,<Fast key="api"/>,<Team key="team"/>][i]}</div>)}
 </article></section>;
}