import {moves} from "./fog20";
import {useState,useRef,useEffect} from "react";
import {useParams} from "react-router-dom";
import {useAuth} from "../context/useAuth";
import {shuffle,range} from "./classicRules";
import "./Arcade.css";

const cities=["Париж","Лондон","Нью-Йорк","Рим"];
const pics=import.meta.glob("../assets/city20-*.jpg",{eager:true,import:"default"});
const words=[["orbit","орбита"],["dawn","рассвет"],["crew","экипаж"],["launch","запуск"],["gravity","гравитация"],["moon","луна"],["engine","двигатель"],["dust","пыль"]];
const logic=[
 ["2, 6, 12, 20, …","30","Прибавляем 4, 6, 8, затем 10."],
 ["Вчера был четверг. Что будет послезавтра?","воскресенье","Сегодня пятница."],
 ["У трёх братьев одна общая сестра. Сколько детей?","4","Три брата и одна сестра."],
 ["В гонке ты обошёл второго. Какое у тебя место?","2","Ты занял место второго."],
 ["Сколько пар можно составить из четырёх разных людей?","6","4 × 3 / 2 = 6."],
 ["1, 1, 2, 3, 5, 8, …","13","Сложи два предыдущих числа."],
 ["Куб покрасили и разрезали на 27 одинаковых кубиков. Сколько без краски?","1","Только центральный кубик."],
 ["5 станков делают 5 деталей за 5 минут. Сколько минут потребуется 10 станкам для 10 деталей?","5","Каждый станок делает одну деталь за 5 минут."]
];
function Answer({submit,label="Ответ"}){
 return <form onSubmit={e=>{e.preventDefault();const v=e.currentTarget.elements.response.value.trim();if(v){submit(v.toLowerCase());e.currentTarget.reset()}}}>
 <input name="response" required maxLength={100} aria-label={label} placeholder={label} autoComplete="off"/><button>Проверить</button></form>;
}
function Quiz({items,photo=false}){
 const [order]=useState(()=>shuffle(items).map(row=>[...row,shuffle(row.slice(1))])),[i,next]=useState(0),[score,point]=useState(0),[answer,mark]=useState("");
 if(i===order.length)return <h2>Результат · {score} из {i}</h2>;
 const [q,a]=order[i];
 return <><small>Раунд {i+1} / {order.length} · Верно {score}</small>
 {photo?<img className="city20" src={pics["../assets/city20-"+q+".jpg"]} alt="В каком городе сделан снимок?"/>:<h2>{q}</h2>}
 <div>{(photo?cities:order[i].at(-1)).map(x=><button key={x} disabled={!!answer} onClick={()=>{mark(x);if(x===a)point(score+1)}}>{x}</button>)}</div>
 {answer&&<p role="status">{answer===a?"Верно!":"Правильный ответ — "+a} <button onClick={()=>{next(i+1);mark("")}}>Дальше →</button></p>}</>;
}
function Memory(){
 const [cards]=useState(()=>shuffle(words.flat())),[seen,show]=useState([]),[done,save]=useState([]),[moves,count]=useState(0);
 function pick(x){
  if(seen.length!==1)return show([x]);
  count(moves+1);
  if(words.some(pair=>pair.includes(x)&&pair.includes(seen[0]))){save([...done,...seen,x]);show([])}
  else show([...seen,x]);
 }
 return <><p>{done.length===cards.length?"Все пары найдены!":"Соедини английские слова с переводом."} Ходов · {moves}</p>
 <div className="pairs20">{cards.map((s,i)=><button key={s} disabled={done.includes(s)||seen.includes(s)} aria-pressed={done.includes(s)} onClick={()=>pick(s)}>{done.includes(s)||seen.includes(s)?s:i+1}</button>)}</div></>;
}
function Party({mode}){
 const [people,set]=useState([]),[names,edit]=useState("Аня, Олег, Дима, Лиза");
 const [i,turn]=useState(0),[round,advance]=useState(0),[open,reveal]=useState(false),[note,say]=useState("");
 const [agent,assign]=useState(-1),[ended,end]=useState(false),[order]=useState(()=>shuffle(logic));
 const mafia=mode==="spyclass",knock=mode==="survivor";
 const p=people[i];
 if(!p)return <><p>Игра на одном устройстве. Введите разные имена через запятую · {mafia?4:2}–20 игроков.</p>
 <textarea aria-label="Игроки" value={names} maxLength={400} onChange={e=>edit(e.target.value)}/>
 <button onClick={()=>{
 const list=names.split(",").map(x=>x.trim()).filter(Boolean);
 if(list.length<(mafia?4:2)||list.length>20||new Set(list).size!==list.length)return say("Проверь количество и имена.");
 set(list.map(name=>({name,points:0})));assign(Math.floor(Math.random()*list.length));say("");
 }}>Начать</button><p>{note}</p></>;
 if(ended)return <><h2>{note}</h2>{!mafia&&people.slice().sort((a,b)=>b.points-a.points).map(x=><p key={x.name}>{x.name} · {x.points}</p>)}</>;
 if(mafia&&round){

 if(round===2)return <><h2>Голосование · {p.name}</h2>{open?people.map((x,j)=>i!==j&&<button key={j} onClick={()=>{
 const list=people.map((a,k)=>({...a,points:a.points+Number(k===j)}));set(list);reveal(false);
 if(i+1===people.length){const max=Math.max(...list.map(a=>a.points));say((list[agent].points===max&&list.filter(a=>a.points===max).length===1?"Класс победил!":"Агент победил!")+" Агент — "+list[agent].name);end(true)}
 else turn(i+1);
 }}>{x.name}</button>):<button onClick={()=>reveal(true)}>Голосую тайно</button>}</>;
 return <><p>Каждый опиши термин одним предложением, не называя его. Агент пытается смешаться с классом. При равенстве голосов выигрывает агент.</p><button onClick={()=>advance(2)}>К голосованию</button></>;
 }
 const a=2+(round*3+i*7)%13,b=3+(round+i*3)%9;
 const index=round*people.length+i;
 const first=index+3,delta=2+index%7;
 const [question,solution,why]=order[index]||[
  [first,first+delta,first+3*delta,first+6*delta].join(", ")+", …",
  String(first+10*delta),"Прибавляй кратные "+delta+". Следующее число — "+(first+10*delta)+"."];
 
 function check(v){
 const good=v===(knock?String(a*b+round):solution);
 const list=people.map((x,k)=>({...x,points:x.points+Number(i===k&&good)}));
 const left=knock&&!good?list.filter((_,k)=>i!==k):list;
 set(left);say(good?"Верно!":knock?"Выбывает "+p.name+". Ответ — "+(a*b+round):why);
 const j=knock&&!good?i:i+1;
 turn(j%left.length);reveal(false);
 if(left.length===1){say("Победа · "+left[0].name);end(true)}
 else if(j===left.length){advance(round+1);if(!knock&&round===2){say("Итоги трёх раундов");end(true)}}
 }
 return <><p>{note}</p><h2>{p.name} · {mafia?"тайная роль":"раунд "+(round+1)}</h2>
 {!open?<button onClick={()=>{reveal(true);say("")}}>Передали устройство · открыть</button>:mafia?<><h2>{i===agent?"Ты агент. Выясни термин.":"Ученик · "+words[logic.indexOf(order[0])][1]}</h2>
 <button onClick={()=>{reveal(false);turn((i+1)%people.length);if(i+1===people.length)advance(1)}}>Скрыть роль</button></>:<>
 <p>{knock?a+" × "+b+" + "+round+" = ?":question}</p><Answer submit={check}/></>}</>;
}
function Fog(){
 const [board,set]=useState(()=>[..."rnbqkbnrpppppppp"+" ".repeat(32)+"PPPPPPPPRNBQKBNR"].map(s=>s.trim()));
 const [white,flip]=useState(true),[hidden,hide]=useState(false),[selected,select]=useState(null);
 const own=p=>p&&white===(p===p.toUpperCase());
 const visible=new Set(board.flatMap((p,i)=>own(p)?[i,...moves(board,i)]:[]));
 const targets=selected===null?[]:moves(board,selected);
 const side=white?"Белые":"Чёрные";
 if(!board.includes("K")||!board.includes("k"))return <h2>{side} победили</h2>;
 function play(i){
  if(!targets.includes(i))return select(own(board[i])?i:null);
  const next=board.slice();
  next[i]=next[selected];next[selected]="";
  if(next[i].toLowerCase()==="p"&&(i<8||i>=56))next[i]=white?"Q":"q";
  set(next);select(null);
  if(board[i].toLowerCase()!=="k"){flip(!white);hide(true)}
 }
 return <><p>Захвати короля. Видны свои фигуры и доступные им поля. В этой версии нет шаха, рокировки и взятия на проходе. Пешка становится ферзём.</p>
 <h2>{side}</h2>{hidden?<button onClick={()=>hide(false)}>Открыть доску</button>:<div className="fog20">{range(64).map(k=>{
 const i=white?k:63-k,p=board[i],seen=visible.has(i);
 return <button key={i} disabled={!seen} aria-label={"abcdefgh"[i%8]+(8-Math.floor(i/8))} className={seen?(i+Math.floor(i/8))%2?"dark20":"light20":"mist20"} aria-pressed={selected===i||targets.includes(i)} onClick={()=>play(i)}>
 {seen&&p?"♔♕♖♗♘♙♚♛♜♝♞♟"["KQRBNPkqrbnp".indexOf(p)]:targets.includes(i)?"•":""}</button>;
 })}</div>}</>;
}
function Duo(){
 const [hint,set]=useState(0),[message,say]=useState(""),[index,next]=useState(0);
 const [codes]=useState(()=>range(3).map(()=>[1+Math.floor(Math.random()*8),1+Math.floor(Math.random()*8)]));
 if(index===3)return <h2>Три шлюза открыты!</h2>;
 const [a,b]=codes[index];
 return <><h2>Шлюз {index+1} · двузначный код</h2>
 {hint?<><p>{hint===1?"Сумма цифр равна "+(a+b):"Первая цифра минус вторая равна "+(a-b)}</p><button onClick={()=>set(0)}>Скрыть перед передачей</button></>:<>
 <p>Посмотрите подсказки по очереди, затем обсудите решение.</p>
 <button onClick={()=>set(1)}>Первый пилот</button><button onClick={()=>set(2)}>Второй пилот</button>
 <Answer label="Код" submit={v=>{if(v===String(a*10+b)){next(index+1);say("")}else say("Код не подошёл")}}/><p>{message}</p></>}</>;
}
function Shop(){
 const [cash,pay]=useState(100),[price,change]=useState(7),[qty,buy]=useState(10),[day,tick]=useState(0),[log,record]=useState([]);
 const demand=[18,15,22,17,26,24,21][day];
 const over=day===7||cash<3;
 return <><h2>{over?cash>=260?"Цель достигнута!":"Смена завершена":"День "+(day+1)+" / 7"} · {cash} монет</h2>
 <p>Собери 260 монет за неделю. Порция стоит 3 монеты, аренда — 8 за день. Остатки списываются.</p>
 {!over&&<><p>Базовый спрос · {demand}. Каждый шаг цены выше 4 уменьшает его на 2.</p>
 <label>Цена · {price}<input type="range" min="4" max="14" value={price} onChange={e=>change(+e.target.value)}/></label>
 <label>Закупить · {qty}<input type="range" min="1" max="26" value={qty} onChange={e=>buy(+e.target.value)}/></label>
 <button disabled={qty*3>cash} onClick={()=>{
 const sold=Math.min(qty,Math.max(0,demand-2*(price-4)));
 const profit=sold*price-qty*3-8;
 record(["День "+(day+1)+" · продано "+sold+" из "+qty+" · итог "+profit,...log]);pay(cash+profit);tick(day+1);
 }}>Открыть кафе за {qty*3}</button></>}
 {log.map(s=><p key={s}>{s}</p>)}</>;
}
function Jump(){
 const [stage,step]=useState(0),[lives,hurt]=useState(3),[x,place]=useState(1),[busy,lock]=useState(false);
 const [levels]=useState(()=>range(8).map(i=>{
 const a=2+i,b=2+Math.floor(Math.random()*8),n=a*b;
 return [a+" × "+b,shuffle([n,n+a,n-1]),n];
 }));
 const timer=useRef();
 useEffect(()=>()=>clearTimeout(timer.current),[]);
 if(stage===8||!lives)return <h2>{stage===8?"Станция достигнута!":"Попытки закончились"} · {stage} / 8</h2>;
 const [q,options,n]=levels[stage];
 return <><h2>Прыжок {stage+1} / 8 · {q} · {"♥".repeat(lives)}</h2>
 <p>Прыгни на платформу с правильным ответом.</p>
 <div className="jump20"><span style={{left:(x*33.333+16.667)+"%",bottom:busy?115:20}}>🧑‍🚀</span>
 {options.map((v,i)=><button disabled={busy} key={v} onClick={()=>{
 place(i);lock(true);
 timer.current=setTimeout(()=>{if(v===n)step(stage+1);else hurt(lives-1);lock(false)},550);
 }}>{v}</button>)}</div></>;
}
function Maker({storage}){
 const [items,set]=useState(()=>{try{return JSON.parse(localStorage.getItem(storage))||[]}catch{return []}});
 const [play,start]=useState(false),[note,say]=useState("");
 function save(rows){
 set(rows);try{localStorage.setItem(storage,JSON.stringify(rows));say("Сохранено в браузере")}catch{say("Хранилище недоступно")}
 }
 if(play)return <><Quiz items={items}/><button onClick={()=>start(false)}>К редактору</button></>;
 return <><p>Собери викторину · до 30 вопросов. Первый ответ верный, при игре варианты перемешиваются.</p>
 <form onSubmit={e=>{
 e.preventDefault();const row=Array.from(new FormData(e.currentTarget).values(),s=>s.trim());
 if(row.some(x=>!x)||new Set(row.slice(1)).size!==3)return say("Заполни поля и укажи разные ответы.");
 save([...items,row]);e.currentTarget.reset();
 }}>{["Вопрос","Верный ответ","Вариант 2","Вариант 3"].map(s=><input key={s} required maxLength={140} name={s} aria-label={s} placeholder={s}/>)}<button disabled={items.length>=30}>Добавить</button></form>
 <p role="status">{note}</p>
 {items.map(([q],i)=><p key={i}>{q} <button onClick={()=>save(items.filter((_,j)=>j!==i))}>Удалить</button></p>)}
 <button disabled={!items.length} onClick={()=>start(true)}>Играть</button></>;
}

export default function Arcade(){
 const {gameId}=useParams(),{user,loading}=useAuth();
 const [round,restart]=useState(0);
 if(loading&&gameId==="maker")return <p>Загрузка викторины…</p>;
 return <div className="arcade20"><div key={round}>
 {gameId==="cities"?<Quiz photo items={cities.map((name,i)=>[i,name])}/>:gameId==="pairs"?<Memory/>:gameId==="fog"?<Fog/>:gameId==="airlock"?<Duo/>:gameId==="cafe"?<Shop/>:gameId==="jumper"?<Jump/>:gameId==="maker"?<Maker key={user?.username} storage={"deepstep.quiz20."+JSON.stringify(user?.username??null)}/>:<Party mode={gameId}/>}
 </div><button onClick={()=>restart(round+1)}>↻ Заново</button></div>;
}