import {websocketUrl} from "../api/client";
import {useEffect, useRef, useState} from "react";
import {advance} from "./queueLab";

export function SocketLab(){
  const socket=useRef(null);
  const [state,status]=useState("Отключено");
  const [message,edit]=useState("Привет, DeepStep!");
  const [events,update]=useState([]);
  const connected=state==="Подключено";
  function log(kind,text){
    const time=new Date().toLocaleTimeString();
    update(list=>[...list.slice(-49),{time,kind,text}]);
  }
  useEffect(()=>()=>{const ws=socket.current;socket.current=null;ws?.close()},[]);
  function connect(){
    if(socket.current)return;
    status("Подключение…");
    try{
      const ws=new WebSocket(websocketUrl("/ws/chess/lab/"));
      socket.current=ws;
      const timeout=setTimeout(()=>{if(ws.readyState===0)ws.close()},8000);
      ws.onopen=()=>{
        clearTimeout(timeout);
        if(socket.current===ws){status("Подключено");log("open","Соединение открыто")}
      };
      ws.onmessage=e=>{if(socket.current===ws)log("↓ message",e.data)};
      ws.onclose=e=>{
        clearTimeout(timeout);
        if(socket.current!==ws)return;
        socket.current=null;
        status("Отключено");
        log("close",e.code+" · "+(e.code===1000?"Соединение закрыто":e.code===1008?"Слишком много сообщений. Подключись повторно.":"Проверь подключение и повтори попытку."));
      };
    }catch{status("Отключено");log("error","Браузер не открыл соединение.")}
  }
  function send(e){
    e.preventDefault();
    if(socket.current?.readyState!==1||!message.trim())return;
    socket.current.send(message);
    log("↑ send",message);
  }
  return <div className="net-lab">
    <p>Подключись и отправь текст. Сервер вернёт его только в эту вкладку. Сравни события send и message в журнале.</p>
    <div className="lab-cells">
      <button className="ws-connect" disabled={state!=="Отключено"} onClick={connect}>Подключиться</button>
      <button disabled={!connected} onClick={()=>socket.current?.close(1000)}>Отключиться</button>
    </div>
    <strong role="status">{state}</strong>
    <form className="lab-cells" onSubmit={send}>
      <input aria-label="Текст сообщения" maxLength={1000} value={message} onChange={e=>edit(e.target.value)}/>
      <button disabled={!connected||!message.trim()}>Отправить</button>
    </form>
    <pre role="log">{events.length?[...events].reverse().map(e=>e.time+"  "+e.kind+"  "+e.text).join("\n"):"Здесь появятся последние 50 событий."}</pre>
    <div><button onClick={()=>update([])}>Очистить журнал</button></div>
  </div>;
}

const stages=[["queued","Redis · очередь"],["active","Celery · обработка"],["done","Готово"]];
export function QueueLab(){
  const [jobs,set]=useState([]);
  const [running,toggle]=useState(true);
  const [auto,play]=useState(false);
  const [fail,simulate]=useState(false);
  const [name,choose]=useState("Проверить тест");
  const id=useRef(0);
  const pending=jobs.some(j=>j.state!=="done");
  useEffect(()=>{
    if(!auto||!running||!pending)return;
    const timer=setInterval(()=>set(rows=>advance(rows,true)),1300);
    return ()=>clearInterval(timer);
  },[auto,running,pending]);
  function add(){
    const job={id:++id.current,name,fail,attempt:0,state:"queued"};
    set(rows=>[...rows,job]);
  }
  return <div className="net-lab">
    <p>Симулятор в браузере. Добавь задачу в очередь Redis. На первом шаге воркер Celery заберёт её, на следующем завершит или отправит на повтор.</p>
    <div className="lab-cells">
      <select aria-label="Задача" value={name} onChange={e=>choose(e.target.value)}>
        <option>Проверить тест</option><option>Собрать отчёт</option><option>Создать сертификат</option>
      </select>
      <button disabled={jobs.length>=30} onClick={add}>Добавить задачу</button>
    </div>
    <label><input type="checkbox" checked={fail} onChange={e=>simulate(e.target.checked)}/> Ошибка при первой попытке у новых задач</label>
    <div className="lab-cells">
      <button className="queue-step" disabled={!running||auto||!pending} onClick={()=>set(advance(jobs,true))}>Следующий шаг</button>
      <button aria-pressed={auto} onClick={()=>play(!auto)}>{auto?"Пауза":"Автозапуск"}</button>
      <button onClick={()=>toggle(!running)}>{running?"Остановить воркер":"Запустить воркер"}</button>
      <button onClick={()=>{set([]);play(false);simulate(false);toggle(true)}}>Сбросить</button>
    </div>
    <p role="status">{running?"Воркер включён":"Воркер остановлен, обработка приостановлена"} · {jobs.length}/30 {jobs.length>=30?" · Для новой серии нажми «Сбросить»":""}</p>
    <div className="queue-flow" aria-live="polite">{stages.map(([state,title])=>{
      const rows=jobs.filter(j=>(j.state==="retry"?"queued":j.state)===state);
      return <section key={state} data-stage={state}>
        <strong>{title} · {rows.length}</strong>
        {rows.map(j=><p key={j.id}>#{j.id} · {j.name}<br/><small>{j.state==="retry"?"Ошибка · ждёт повтора":j.attempt?"Попытка "+j.attempt:"Ожидает"}</small></p>)}
      </section>;
    })}</div>
  </div>;
}
