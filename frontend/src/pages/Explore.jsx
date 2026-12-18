import {useEffect,useRef,useState} from "react";
import "./explore23.css";

function Choices({items,i,set}){
 return <div className="lab-options">{items.map((v,j)=><button key={v} aria-pressed={i===j} onClick={()=>set(j)}>{v}</button>)}</div>;
}
function Slider({label,value,max,change,min=0,step=1}){
 return <label>{label} · {value}<input type="range" min={min} max={max} step={step} value={value} onChange={e=>change(+e.target.value)}/></label>;
}
function Stats({items}){
 return <div className="stats23">{items.map(([name,value])=><div key={name}><small>{name}</small><strong>{value}</strong></div>)}</div>;
}
const locations=[[41,29,"Константинополь"],[24,-74,"Багамские острова"],[49,2,"Париж"],[48,16,"Вена"],[38,-122,"Сан-Франциско · подписание Устава"],[46,63,"Байконур"],[46,63,"Байконур · старт"],[28,-81,"Флорида · старт «Аполлона-11»"],[39,69,"Душанбе"],[41,-74,"Нью-Йорк"]];
export function HistoryMap({index,select,events}){
 const ref=useRef(null);
 useEffect(()=>{
 let live=true;
 import("./land10.json").then(({default:land})=>{
 if(!live)return;
 const c=ref.current.getContext("2d");
 c.fillStyle="#69cdba";
 for(let j=0;j<land.length;j+=2)c.fillRect((land[j+1]+180)*3,(90-land[j])*3,3,3);
 });
 return ()=>{live=false};
 },[]);
 return <><div className="world23"><canvas width="1080" height="540" ref={ref} aria-hidden="true"/>
 {locations.map(([y,x,name],j)=>locations.findIndex(([lat,lon])=>lat===y&&lon===x)===j&&
 <button key={name} title={name} aria-label={name} aria-pressed={locations[index][0]===y&&locations[index][1]===x} style={{left:(x+180)/3.6+"%",top:(90-y)/1.8+"%"}} onClick={()=>select(j===5&&index===5?6:j)}/>)}</div>
 <label>Место и год<select className="location23" value={index} onChange={e=>select(+e.target.value)}>{locations.map((loc,i)=><option key={i} value={i}>{events[i][0]} · {loc[2]}</option>)}</select></label>
 <p>{locations[index][2]} · {events[index][0]} · {events[index][1]}</p>
 <Slider label="Событие" value={index+1} min={1} max={events.length} change={n=>select(n-1)}/>
 <small>Отмечены места, связанные с событиями. Основа карты — Natural Earth.</small></>;
}

const exhibits=[
 ["Солнечные часы","Положение тени меняется вместе с видимым движением Солнца. Так можно отслеживать местное солнечное время.","Что произойдёт в пасмурный день?","Без чёткой тени показание трудно прочитать."],
 ["Книгопечатание","Из отдельных литер собирают строку. Один набор можно использовать для нескольких оттисков.","Почему на литере знак зеркальный?","При переносе на бумагу изображение отражается."],
 ["Первый спутник","В 1957 году «Спутник-1» вышел на орбиту Земли. Четыре длинные антенны передавали радиосигналы.","Как его замечали с Земли?","Приёмники улавливали короткие сигналы радиопередатчиков."]
];
export function Museum(){
 const [i,set]=useState(0),[angle,turn]=useState(0);
 const [name,description,q,a]=exhibits[i];
 return <><Choices items={exhibits.map(x=>x[0])} i={i} set={set}/>
 <svg viewBox="0 0 400 240" className="view23" role="img" aria-label={name}>
 <defs><radialGradient id="silver23" cx=".32" cy=".2" r=".8"><stop stopColor="white"/><stop offset=".65" stopColor="#899cc2"/><stop offset="1" stopColor="#283555"/></radialGradient></defs>
 <ellipse cx="200" cy="208" rx="130" ry="14" fill="#699be4" opacity=".23"/>
 <g transform={"rotate("+angle+" 200 120)"} fill="url(#silver23)">
 {i===0?<><circle cx="200" cy="120" r="90" fill="#ce9859"/>{Array.from({length:24},(_,k)=><path key={k} stroke="#452915" d="M200 33V48" transform={"rotate("+k*15+" 200 120)"}/>)}
 <path d="M200 120L257 75 211 126Z" fill="#634123"/><path d="M200 120L185 57 213 120Z"/></>:i===1?
 <>{[0,1,2].map(k=><g key={k}><rect x={91+74*k} y="72" width="68" height="96" rx="6"/><text x={-125-74*k} y="136" textAnchor="middle" transform="scale(-1 1)" fill="#142344" fontSize="50">{"ABC"[k]}</text></g>)}</>:
 <><path stroke="#c2defa" strokeWidth="3" d="M178 81L40 30M179 105L44 89M182 131L40 165M180 142L72 205"/><circle cx="215" cy="110" r="63"/><ellipse cx="215" cy="110" rx="62" ry="18" stroke="#465678" fill="none" transform="rotate(45 215 110)"/></>}
 </g></svg>
 <Slider label="Поворот модели, °" min={-35} max={35} value={angle} change={turn}/>
 <p>{description}</p><details key={i}><summary>{q}</summary>{a}</details></>;
}

const planets=[["Меркурий",88,58,"#cab8ac"],["Венера",224.7,108,"#f6b969"],["Земля",365.25,150,"#6adbff"],["Марс",687,228,"#ff8665"],["Юпитер",4333,779,"#efbc90"],["Сатурн",10759,1434,"#ffe3a1"],["Уран",30687,2873,"#80f8ed"],["Нептун",60190,4495,"#7f98ff"]];
export function Solar({lite}){
 const [i,pick]=useState(2),[day,time]=useState(0),[play,toggle]=useState(false),[speed,rate]=useState(10);
 useEffect(()=>{
 if(!play||lite)return;
 const timer=setInterval(()=>{if(!document.hidden)time(t=>t+speed)},80);
 return ()=>clearInterval(timer);
 },[play,lite,speed]);
 const [name,period,distance]=planets[i];
 return <><Choices items={planets.map(p=>p[0])} i={i} set={pick}/>
 <svg viewBox="-220 -220 440 440" className="view23" aria-label="Схема орбит">
 <circle r="19" fill="#ffca68"/>
 {planets.map(([label,days,,color],k)=>{
 const r=39+k*24;
 return <g key={label} transform={"rotate("+(k*113+day*360/days)+")"}>
 <circle r={r} stroke={k===i?color:"#354368"} fill="none"/>
 <circle cx={r} r={k===i?10:6} fill={color} stroke={k===i?"white":"none"} onClick={()=>pick(k)}/>
 {k===5&&<ellipse cx={r} rx="15" ry="4" stroke={color} fill="none"/>}</g>})}</svg>
 <Stats items={[["Планета",name],["Год, земных суток",period],["От Солнца, млн км",distance]]}/>
 <div className="lab-options">{!lite&&<button onClick={()=>toggle(!play)}>{play?"Пауза":"Запустить"}</button>}<button onClick={()=>time(t=>t+speed)}>Шаг →</button><button onClick={()=>{toggle(false);time(0)}}>Сначала</button></div>
 <Slider label="Суток за шаг" value={speed} max={100} min={1} change={rate}/>
 <p>День {day}. Круговые орбиты, размеры и начальные положения условны. Периоды округлены. <a href="https://nssdc.gsfc.nasa.gov/planetary/factsheet/">NASA</a></p></>;
}
export function Moon(){
 const [day,time]=useState(7);
 const angle=day*2*Math.PI/29.53,lit=(1-Math.cos(angle))/2;
 const phases=["Новолуние","Растущий серп","Первая четверть","Растущая Луна","Полнолуние","Убывающая Луна","Последняя четверть","Убывающий серп"];
 return <><svg viewBox="0 0 360 190" className="view23">
 <circle cx="180" cy="95" r="77" fill="#252d4c"/>
 <g transform={day>14.765?"translate(360 0) scale(-1 1)":undefined}>
 <path fill="#fff0c7" d={"M180 18A77 77 0 0 1 180 172A"+Math.abs(Math.cos(angle)*77)+" 77 0 0 "+(lit>.5?1:0)+" 180 18Z"}/></g></svg>
 <Slider label="Сутки от новолуния" value={day} change={time} max={29.5} step={.1}/>
 <Stats items={[["Ближайшая фаза",phases[Math.round(day/29.53*8)%8]],["Видно освещённым",Math.round(lit*100)+"%"]]}/>
 <p>За цикл меняется видимая с Земли часть освещённой половины Луны. Упрощённый вид для Северного полушария. <a href="https://science.nasa.gov/moon/moon-phases/">NASA</a></p></>;
}
export function Physics(){
 const [mass,weigh]=useState(3),[force,push]=useState(6),[t,time]=useState(3);
 const a=force/mass,x=a*t*t/2;
 const points=Array.from({length:101},(_,i)=>[35+i*3.5,182-150*(i/100)**2].join(",")).join(" ");
 return <><p>Постоянная сила разгоняет тележку из состояния покоя без трения. Измени массу и сравни пройденный путь.</p>
 <svg className="view23" viewBox="0 0 420 260" aria-label="График пути от времени">
 <path d="M35 15V182H396M22 243H398" stroke="#8baae0" fill="none"/>
 <text x="3" y="17" fill="white">м</text><text x="381" y="200" fill="white">10 с</text>
 <text x="45" y="30" fill="#99ffde">{+(50*a).toFixed(2)} м</text>
 <polyline points={points} stroke="#85ffe0" fill="none" strokeWidth="3"/>
 <circle cx={35+t*35} cy={182-1.5*t*t} r="7" fill="#ffca76"/>
 <g transform={"translate("+(35+x*.35)+" 225)"}><rect x="-13" y="-9" width="26" height="18" rx="4" fill="#ffca76"/><circle cx="-8" cy="12" r="5" fill="#aab7da"/><circle cx="8" cy="12" r="5" fill="#aab7da"/></g></svg>
 <small>Высота графика автоматически подстраивается. Шкала пути тележки фиксирована от 0 до 1000 м.</small>
 <Slider label="Сила, Н" min={1} max={20} value={force} change={push}/><Slider label="Масса, кг" min={1} max={10} value={mass} change={weigh}/><Slider label="Время, с" value={t} max={10} step={.1} change={time}/>
 <Stats items={[["a = F / m",+a.toFixed(2)+" м/с²"],["v = at",+(a*t).toFixed(2)+" м/с"],["s = at² / 2",+x.toFixed(2)+" м"]]}/></>;
}
export function Budget(){
 const [income,earn]=useState(1200),[needs,spend]=useState(650),[fun,buy]=useState(200),[goal,aim]=useState(2000);
 const balance=income-needs-fun;
 return <><p>Распредели условный месячный доход. Сколько месяцев займёт накопление на новый ноутбук?</p>
 {[[income,earn,"Доход"],[needs,spend,"Обязательные расходы"],[fun,buy,"Развлечения"],[goal,aim,"Цель"]].map(([v,f,label])=><Slider key={label} label={label} value={v} change={f} min={f===aim?50:0} max={5000} step={50}/>)}
 <div className="bar23">{[needs,fun,Math.max(0,balance)].map((v,i)=><span key={i} style={{flex:v,background:["#aebfff","#ffc690","#7ff2ce"][i]}}/>)}</div>
 <Stats items={[["Расходы",needs+fun],["Остаток",balance],["До цели",balance>0?Math.ceil(goal/balance)+" мес.":"Пока недостижима"]]}/>
 <p>{balance<0?"Дефицит · "+(-balance)+". Попробуй уменьшить расходы.":"Модель предполагает одинаковый бюджет каждый месяц и нулевые начальные накопления."}</p></>;
}
const passages=[
 ["В школьной обсерватории ребята составили карту звёздного неба. Первый вечер был облачным. Во второй вечер они увидели Луну, а на третий смогли разглядеть кольца Сатурна. Все наблюдения команда записала в синий журнал.","Когда увидели кольца Сатурна?",["В первый вечер","Во второй","В третий"],2],
 ["Команда робототехники получила задание перевезти три кубика. Первая модель двигалась быстро, но теряла груз на поворотах. Инженеры добавили бортики и снизили скорость. Со второй попытки все кубики доехали до финиша.","Что помогло сохранить груз?",["Бортики и снижение скорости","Увеличение скорости","Новый двигатель"],0],
 ["На экскурсии по музею Лейла увидела старинные часы. Экскурсовод показал, как определить время по тени. После обеда пошёл дождь, и класс перешёл в зал с механическими часами.","Куда класс перешёл после дождя?",["В планетарий","В зал механических часов","В библиотеку"],1]
];
export function Reading(){
 const [i,choose]=useState(0),[speed,rate]=useState(180),[pos,move]=useState(-1),[running,start]=useState(false),[answer,check]=useState(null);
 const [text,q,options,correct]=passages[i],words=text.split(" ");
 useEffect(()=>{
 if(!running||pos>=words.length)return;
 const id=setTimeout(()=>move(pos+1),60000/speed);
 return ()=>clearTimeout(id);
 },[running,pos,speed,words.length]);
 function reset(){move(-1);start(false);check(null)}
 return <><Slider label="Темп, слов в минуту" value={speed} change={rate} min={60} max={480} step={20}/>
 {pos<words.length?<><div className="word23">{pos<0?"Текст "+(i+1):words[pos]}</div>
 <progress value={Math.max(0,pos)} max={words.length}/>
 <button onClick={()=>{if(pos<0)move(0);start(!running)}}>{running?"Пауза":pos<0?"Начать":"Продолжить"}</button></>:<>
 <h3>{q}</h3>{options.map((v,j)=><button key={v} disabled={answer!==null} onClick={()=>check(j)}>{v}</button>)}
 {answer!==null&&<p>{answer===correct?"Верно!":"Ответ — "+options[correct]} · {text}</p>}</>}
 <div className="lab-options"><button onClick={reset}>Сбросить</button><button onClick={()=>{reset();choose((i+1)%passages.length)}}>Другой текст</button></div></>;
}
const cases=[
 ["Трое знакомых любят математику. Значит, её любят все школьники.",0,"Три человека не представляют всех школьников."],
 ["Летом растут продажи мороженого и число купающихся. Значит, мороженое заставляет людей плавать.",1,"Оба показателя могут зависеть от жары."],
 ["Либо ты получишь высший балл, либо зря учился.",2,"Есть другие результаты, например освоение сложной темы."],
 ["Я прочитал два отзыва о курсе. Теперь точно знаю мнение всех выпускников.",0,"Отзывы дают слишком мало данных."],
 ["После смены обложки оценки выросли. Дело точно в цвете тетради.",1,"Последовательность событий сама по себе не доказывает причину."],
 ["Нужно выбрать между книгами и видео. Совмещать их нельзя.",2,"Можно использовать оба формата."]
];
export function Critical(){
 const [i,select]=useState(0),[score,count]=useState(0),[answer,check]=useState(null);
 if(i===cases.length)return <><h3>Верно · {score} из {i}</h3><button onClick={()=>{select(0);count(0)}}>Повторить</button></>;
 const [claim,key,why]=cases[i];
 return <><p>Найди ошибку в рассуждении · {i+1} / {cases.length}</p><blockquote className="word23">{claim}</blockquote>
 <div className="lab-options">{["Поспешное обобщение","Ложная причина","Ложный выбор"].map((v,j)=><button key={v} disabled={answer!==null} aria-pressed={answer===j} onClick={()=>{check(j);if(j===key)count(score+1)}}>{v}</button>)}</div>
 {answer!==null&&<><p>{answer===key?"Верно!":"Попробуй разобрать аргумент."} {why}</p><button onClick={()=>{select(i+1);check(null)}}>Дальше →</button></>}</>;
}
export function OrganQuiz({organs}){
 const [i,ask]=useState(0),[guess,check]=useState(null);
 return <details><summary>Проверить знание органов</summary>
 <p>{organs[i][1]}</p><Choices items={organs.map(o=>o[0])} i={guess} set={check}/>
 {guess!==null&&<p>{guess===i?"Верно!":"Попробуй ещё."}</p>}
 <button onClick={()=>{check(null);ask((i+1)%organs.length)}}>Следующий вопрос</button></details>;
}
export function Measures({parallel,a,b,v,current,on}){
 return <><Stats items={[[a,1],[b,2]].map(([r,i])=>{
 const u=on?(parallel?v:current*r):0;
 return ["Резистор "+i,+(u/r).toFixed(2)+" А · "+(+u.toFixed(2))+" В · "+(+(u*u/r).toFixed(2))+" Вт"];
 })}/><p>{parallel?"Обе ветви подключены к одному напряжению. Общий ток равен сумме токов ветвей.":"Ток одинаков в обоих резисторах. В замкнутой цепи напряжения на них складываются."}</p></>;
}