import {useState} from "react";
import {useParams} from "react-router-dom";
import "./missions.css";

const puzzles={
 escape:[
 ["Сейф. Продолжи ряд и введи следующее число.","3 → 7 → 15 → 31 → ?","63","Удвой предыдущее число и прибавь единицу."],
 ["В сейфе двоичный ключ. Переведи его в десятичную систему.","10110","22","Сложи веса единичных разрядов: 16, 4 и 2."],
 ["Последний замок. Введи три цифры по порядку.","Первая — половина 8. Вторая на 3 больше первой. Сумма всех цифр равна 16.","475","Из 16 вычти две первые цифры."]],
 repair:[
 ["Замени знак вопроса оператором сравнения.","if fuel ? 0:\n    print('Пусто')","==","Один знак равенства присваивает значение, два сравнивают."],
 ["Исправь границу range, чтобы вывести 1, 2, 3, 4.","for i in range(1, ?):\n    print(i)","5","Правая граница не включается."],
 ["Вставь метод добавления одного элемента в конец списка.","items = []\nitems.?(42)","append","Нужен append, который принимает один объект."],
 ["Вставь ключевое слово, чтобы функция вернула значение.","def double(x):\n    ? x * 2","return","print выводит значение, return возвращает его."]],
 predict:[
 ["Что напечатает программа?","print(2 + 3 * 4)","14","Сначала умножение."],
 ["Введи строку без кавычек.","print('planet'[1:4])","lan","Возьми символы с индексами 1, 2 и 3."],
 ["Сколько элементов осталось?","a = [1, 2]\nb = a\nb.append(3)\nprint(len(a))","3","Обе переменные ссылаются на один список."],
 ["Чему равен результат?","print(sum(i for i in range(6) if i % 2))","9","Сложи нечётные числа от 0 до 5."]],
 translate:[
 ["Исправь выделенное слово в переводе.","I actually agree.\nЯ [актуально] согласен.","действительно|на самом деле|в самом деле|и правда","Actually означает «на самом деле»."],
 ["Замени ошибочное слово.","She reads a magazine.\nОна читает [магазин].","журнал","Magazine — журнал."],
 ["Исправь перевод слова library.","We went to the library.\nМы пошли в [книжный магазин].","библиотеку","Книжный магазин — bookstore."],
 ["Замени ошибочное слово.","He is a chef.\nОн [начальник].","повар|шеф-повар|шеф","Chef руководит кухней."]]
};
function Puzzle({rows}){
 const [i,next]=useState(0),[value,edit]=useState(""),[note,say]=useState(""),[wins,score]=useState(0);
 if(i===rows.length)return <h2>Миссия завершена · без подсказок {wins} из {rows.length}</h2>;
 const [title,code,answers,hint]=rows[i];
 function check(e){
   e.preventDefault();
   const text=value.trim();
   if(!answers.split("|").includes(rows===puzzles.translate?text.toLowerCase():text)){say("Попробуй ещё раз. "+hint);return}
   if(!note)score(wins+1);
   next(i+1);edit("");say("");
 }
 return <form onSubmit={check}>
   <small>Этап {i+1} / {rows.length}</small><h2>{title}</h2><pre>{code}</pre>
   <input aria-label="Ответ" autoComplete="off" maxLength={80} value={value} onChange={e=>edit(e.target.value)} placeholder="Твой ответ"/>
   <button disabled={!value.trim()}>Проверить</button>
   <button type="button" onClick={()=>say(hint)}>Подсказка</button>
   <p role="status">{note}</p>
 </form>;
}

const crew=["Лея","Рэй","Мира","Ян"];
function Detective(){
 const [culprit]=useState(()=>Math.floor(Math.random()*4));
 const [seen,open]=useState([]),[pick,accuse]=useState(null);
 const clues=["Ключ принадлежит "+(culprit<2?"первой":"второй")+" смене.","На камере виден "+(culprit%2?"синий":"белый")+" скафандр.","Часы камеры и журнала синхронизированы. Смена не менялась."];
 return <>
 <h2>Кто отключил антенну?</h2>
 <p>Проверь журнал и камеру, затем выбери одного подозреваемого. На обвинение есть одна попытка.</p>
 {["Журнал доступа","Запись камеры","Часы"].map((label,i)=><button key={label} disabled={seen.includes(i)} onClick={()=>open([...seen,i])}>{seen.includes(i)?clues[i]:label}</button>)}
 {crew.map((name,i)=><button key={name} disabled={pick!==null||!seen.includes(0)||!seen.includes(1)} onClick={()=>accuse(i)}>{name} · смена {i<2?1:2} · {i%2?"синий":"белый"}</button>)}
 {pick!==null&&<strong role="status">{pick===culprit?"Дело раскрыто!":"Ошибка."} Улики указывают на персонажа по имени {crew[culprit]}.</strong>}
 </>;
}

const properties={"flex-direction":["row","column"],"justify-content":["flex-start","center","space-between"],"align-items":["flex-start","center","flex-end"],"gap":["0px","10px","20px"]};
const targets=[[0,1,1,1],[1,0,2,2],[0,2,0,0]];
function Layout(){
 const [stage,next]=useState(0),[values,set]=useState([0,0,0,0]);
 const target=targets[stage];
 if(!target)return <h2>Все три макета совпали!</h2>;
 function box([d,j,a,g]){
   return <div className="mission-box" style={{flexDirection:properties["flex-direction"][d],justifyContent:properties["justify-content"][j],alignItems:properties["align-items"][a],gap:properties.gap[g]}}><i/><i/><i/></div>;
 }
 const ok=target.every((v,i)=>v===values[i]||(i===3&&target[1]===2));
 return <>
 <h2>Макет {stage+1} / 3 · Flexbox</h2>
 <div className="mission-grid"><div>Образец{box(target)}</div><div>Твой результат{box(values)}</div></div>
 {Object.entries(properties).map(([name,options],i)=><label key={name}>{name} <select value={values[i]} onChange={e=>set(values.map((v,k)=>i===k?Number(e.target.value):v))}>{options.map((option,n)=><option key={option} value={n}>{option}</option>)}</select></label>)}
 <button disabled={!ok} onClick={()=>{next(stage+1);set([0,0,0,0])}}>{ok?"Совпало · дальше":"Настрой расположение блоков"}</button>
 </>;
}

const events=["Штатная смена","Утечка воздуха","Метеориты","Затмение","Метеориты","Утечка воздуха","Затмение","Штатная смена"];
const actions=["Зарядить батареи","Очистить воздух","Починить корпус"];
function Station(){
 const [stock,set]=useState([65,65,65]),[turn,next]=useState(0);
 const loss=[10,10,10];
 const risk={"Утечка воздуха":1,"Метеориты":2,"Затмение":0}[events[turn]];
 if(risk!==undefined)loss[risk]+=15;
 const lost=stock.some(v=>v<=0);
 return <>
 <h2>{lost?"Авария · ресурс исчерпан":turn===8?"Станция спасена!":"Смена "+(turn+1)+" / 8 · "+events[turn]}</h2>
 {["Энергия","Кислород","Прочность"].map((name,i)=><label key={name}>{name} · {stock[i]}% {turn<8&&!lost?"(−"+loss[i]+")":""}<progress max="100" value={stock[i]}/></label>)}
 {!lost&&turn<8&&<><p>Выбери одну систему. Она получит 30 единиц до списания расходов смены. Вместимость 100. Удержи все ресурсы выше нуля.</p>
 {actions.map((action,i)=><button key={action} onClick={()=>{set(stock.map((v,j)=>Math.max(0,Math.min(100,v+(i===j?30:0))-loss[j])));next(turn+1)}}>{action}</button>)}</>}
 </>;
}

const lots=[
 ["Космос","Какой спутник вращается вокруг Земли?","Луна","Фобос","Европа"],
 ["Информатика","Сколько бит в одном байте?","8","16","4"],
 ["География","Самый большой океан?","Тихий","Атлантический","Индийский"],
 ["Математика","Чему равно 3 в четвёртой степени?","81","64","12"],
 ["Английский","Множественное число слова child?","children","childs","childes"],
 ["Физика","В чём измеряют силу?","Ньютон","Ватт","Джоуль"]
];
function Auction(){
 const [n,next]=useState(0),[bid,raise]=useState(0),[scores,set]=useState([0,0]);
 const [player,choose]=useState(0),[sold,sell]=useState(false),[answer,reply]=useState("");
 if(n===lots.length)return <h2>Итог {scores.join(" : ")} · {scores[0]===scores[1]?"Ничья":"Победил игрок "+(scores[0]>scores[1]?1:2)}</h2>;
 const [topic,q,right,b,c]=lots[n];
 return <>
 <strong>Игрок 1 · {scores[0]}　 /　 Игрок 2 · {scores[1]}</strong>
 <h2>Лот {n+1} / 6 · {topic} · ставка {bid}</h2>
 {!sold?<><p>Игрок {player+1}, повышай ставку или уступи вопрос сопернику. Верный ответ прибавит ставку, ошибка вычтет её. Только игровые очки.</p>
 {[1,2,3,4,5].map(v=><button key={v} disabled={v<=bid} onClick={()=>{raise(v);if(v===5)sell(true);else choose(1-player)}}>Ставка {v}</button>)}
 <button disabled={!bid} onClick={()=>{choose(1-player);sell(true)}}>Уступить</button></>:<>
 <p>Отвечает игрок {player+1} · {q}</p>
 {[right,b,c].map((_,i)=>[right,b,c][(i+n+1)%3]).map(v=><button key={v} disabled={!!answer} onClick={()=>{reply(v);set(scores.map((s,i)=>i===player?s+(v===right?bid:-bid):s))}}>{v}</button>)}
 {answer&&<><strong>{answer===right?"Верно!":"Верный ответ — "+right}</strong><button onClick={()=>{next(n+1);raise(0);choose((n+1)%2);sell(false);reply("")}}>Дальше</button></>}
 </>}
 </>;
}
export default function Mission(){
 const {gameId}=useParams();
 const [session,restart]=useState(0);
 const Game={station:Station,auction:Auction,layout:Layout,detective:Detective}[gameId]||Puzzle;
 return <section className="missions">
   <Game key={session} rows={puzzles[gameId]}/>
   <button className="mission-reset" onClick={()=>restart(session+1)}>Начать заново</button>
 </section>;
}
