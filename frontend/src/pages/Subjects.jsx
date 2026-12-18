import {reducedMotionQuery} from "../motion";
import {useEffect,useRef,useState} from "react";
import {Link,useSearchParams} from "react-router-dom";
import "./subjects.css";
import {Museum,Solar,Physics,Budget,Reading,Critical,Moon,OrganQuiz,HistoryMap,Measures} from "./Explore";

function Range({title,value,set,min=1,max=10}){
 return <label>{title} · {value}<input type="range" min={min} max={max} value={value} onChange={e=>set(+e.target.value)}/></label>
}
function Pick({list,value,set}){
 return <div className="lab-options">{list.map((name,i)=><button key={name} aria-pressed={i===value} onClick={()=>set(i)}>{name}</button>)}</div>
}
const symbols="H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og".split(" ");
const names="Водород Гелий Литий Бериллий Бор Углерод Азот Кислород Фтор Неон Натрий Магний Алюминий Кремний Фосфор Сера Хлор Аргон Калий Кальций Скандий Титан Ванадий Хром Марганец Железо Кобальт Никель Медь Цинк Галлий Германий Мышьяк Селен Бром Криптон Рубидий Стронций Иттрий Цирконий Ниобий Молибден Технеций Рутений Родий Палладий Серебро Кадмий Индий Олово Сурьма Теллур Иод Ксенон Цезий Барий Лантан Церий Празеодим Неодим Прометий Самарий Европий Гадолиний Тербий Диспрозий Гольмий Эрбий Тулий Иттербий Лютеций Гафний Тантал Вольфрам Рений Осмий Иридий Платина Золото Ртуть Таллий Свинец Висмут Полоний Астат Радон Франций Радий Актиний Торий Протактиний Уран Нептуний Плутоний Америций Кюрий Берклий Калифорний Эйнштейний Фермий Менделевий Нобелий Лоуренсий Резерфордий Дубний Сиборгий Борий Хассий Мейтнерий Дармштадтий Рентгений Коперниций Нихоний Флеровий Московий Ливерморий Теннессин Оганесон".split(" ");
function position(i){
 const row=[2,10,18,36,54,86,118].findIndex(end=>i<end)+1;
 const n=i-[0,2,10,18,36,54,86][row-1]+1;
 const rare=row>=6&&n>=3&&n<=17;
 return [rare?row+2:row,rare?n:row===1&&n===2?18:row<=3&&n>2?n+10:row>=6&&n>17?n-14:n,row];
}
function Elements(){
 const [i,select]=useState(0),[q,filter]=useState("");
 const [,group,period]=position(i);
 const matches=symbols.map((_,k)=>k).filter(k=>[names[k],symbols[k],String(k+1)].some(s=>s.toLowerCase().replace("йод","иод").startsWith(q.trim().toLowerCase().replace("йод","иод"))));
 return <><input type="search" aria-label="Поиск элемента" placeholder="Название, символ или номер" value={q} onChange={e=>filter(e.target.value)}/>
 <h3>{symbols[i]} · {names[i]}</h3><p>Протонов и электронов в нейтральном атоме по {i+1}. Период {period} · {position(i)[0]>7?period===6?"Лантаноиды":"Актиноиды":"Группа "+group}</p>
 {!matches.length&&<p>Ничего не найдено</p>}
 <div className="lab-scroll"><div className={q.trim()?"lab-options":"lab-grid"}>{matches.map(k=>{
 const [r,c]=position(k);
 return <button key={k} aria-label={names[k]} aria-pressed={i===k} style={q.trim()?{}:{gridArea:r+" / "+c,color:r>7?"#ffd594":c>12?"#87eadd":"#d4bdff"}} onClick={()=>select(k)}><small>{k+1}</small>{symbols[k]}</button>
 })}</div></div></>
}
function drag(set){
 return {onPointerDown:e=>e.currentTarget.setPointerCapture(e.pointerId),onPointerMove:e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))set(a=>((a+Math.round(e.movementX)+540)%360)-180)}};
}
function Geometry(){
 const [kind,pick]=useState(0),[angle,turn]=useState(32),[h,height]=useState(5),[a,size]=useState(5);
 const t=angle*Math.PI/180,s=100/Math.max(a,h);
 const base=[[-1,-1],[1,-1],[1,1],[-1,1]];
 const points=[...base.map(([x,z])=>[x*a,-h,z*a]),...(kind?[[0,h,0]]:base.map(([x,z])=>[x*a,h,z*a]))].map(([x,y,z])=>{
 const depth=x*Math.sin(t)+z*Math.cos(t);
 return [200+s*(x*Math.cos(t)-z*Math.sin(t)),160+s*(depth*.4-y*.9165),depth*.9165+y*.4]
 });
 const faces=[[0,1,2,3],...base.map((_,i)=>kind?[i,(i+1)%4,4]:[i,(i+1)%4,(i+1)%4+4,i+4]),...(kind?[]:[[4,5,6,7]])];
 const depth=f=>f.reduce((n,i)=>n+points[i][2],0)/f.length;
 return <><Pick list={["Призма","Пирамида"]} value={kind} set={pick}/>
 <svg viewBox="0 0 400 320" {...drag(turn)} aria-label="Вращение фигуры"><g stroke="#aeeaff">{faces.map((f,i)=>({f,i})).sort((u,v)=>depth(u.f)-depth(v.f)).map(({f,i})=><polygon key={i} fill={["#344493","#435dc5","#7356de","#3376ae","#5157b5","#7bb9e7"][i]} points={f.map(k=>points[k].slice(0,2).join(",")).join(" ")}/>)}</g></svg>
 <Range title="Поворот, °" value={angle} set={turn} min={-180} max={180}/><Range title="Сторона основания, см" value={a} set={size}/><Range title="Высота, см" value={h} set={height}/>
 <h3>V = a²h{kind?" / 3":""} ≈ {+(a*a*h/(kind?3:1)).toFixed(2)} см³</h3></>
}
function Micro({lite}){
 const [sample,pick]=useState(0),[zoom,set]=useState(2),[focus,tune]=useState(4);
 return <><Pick list={["Кожица лука","Эритроциты"]} value={sample} set={pick}/>
 <svg viewBox="0 0 320 320"><defs><pattern id="cells10" width={sample?36:68} height="36" patternUnits="userSpaceOnUse" patternTransform={"rotate(-22) scale("+zoom/2+")"}>
 {sample?<><circle cx="17" cy="18" r="15" fill="#eb647b"/><ellipse cx="17" cy="18" rx="9" ry="7" fill="#ffb0a7"/></>:<><rect width="68" height="36" fill="#98d9bd" stroke="#226865" strokeWidth="3"/><ellipse cx="14" cy="17" rx="6" ry="8" fill="#395d80"/></>}</pattern></defs>
 <circle cx="160" cy="160" r="150" fill="url(#cells10)" style={{filter:lite?"none":"blur("+Math.abs(focus-6)+"px)",opacity:1-Math.abs(focus-6)/10}}/></svg>
 <Range title="Масштаб" value={zoom} set={set}/><Range title="Фокус" value={focus} set={tune}/>
 <p>{focus===6?"В фокусе. ":"Настрой резкость. "}Учебная схема. {sample?"У зрелых эритроцитов человека нет ядра. Светлый центр соответствует более тонкой части клетки.":"Видны клеточные стенки и окрашенные ядра."}</p></>
}
const organs=[
 ["Мозг","Обрабатывает сигналы и координирует движения.","M83 39Q65 10 100 10Q135 10 117 39Z"],
 ["Лёгкие","В альвеолах кислород переходит в кровь, а углекислый газ выходит из неё.","M95 81Q66 75 67 135L95 129Z M105 81Q134 75 133 135L105 129Z"],
 ["Сердце","Сокращениями поддерживает кровоток.","M111 137Q85 110 108 113Q131 104 111 137"],
 ["Печень","Участвует в обмене веществ и вырабатывает желчь.","M69 143Q80 133 107 144L72 164Z"],
 ["Желудок","Перемешивает пищу с желудочным соком.","M112 140Q145 141 119 167L95 165Q116 162 112 140"]
];
function Anatomy(){
 const [i,set]=useState(0);
 return <><svg viewBox="0 0 200 260"><path fill="#253c65" stroke="#659ace" d="M88 63Q44 13 100 4Q156 13 112 63L146 75L177 205L160 210L137 124L145 253H55L63 124L40 210L23 205L54 75Z"/>
 {organs.map(([name,,d],k)=><path key={name} d={d} onClick={()=>set(k)} fill={i===k?"#ffbe76":"#a194d5"} stroke="#111d38" style={{cursor:"pointer"}}/>)}</svg>
 <Pick list={organs.map(o=>o[0])} value={i} set={set}/><p>Схема · {organs[i][0]}. {organs[i][1]}</p><OrganQuiz organs={organs}/></>
}

const events=[[1453,"Падение Константинополя"],[1492,"Первая экспедиция Колумба достигла Карибских островов"],[1789,"Начало Французской революции"],[1914,"Начало Первой мировой войны"],[1945,"Создание ООН"],[1957,"Запуск первого искусственного спутника Земли"],[1961,"Первый полёт человека в космос"],[1969,"Первая высадка людей на Луну"],[1991,"Независимость Таджикистана"],[1992,"Вступление Таджикистана в ООН"]];
function Timeline(){
 const [i,set]=useState(0),[quiz,test]=useState(false),[year,guess]=useState("");
 return <><button onClick={()=>{test(!quiz);guess("")}}>{quiz?"К шкале":"Угадай год"}</button>
 <h3>{events[i][1]}</h3>
 {quiz?<><input type="number" aria-label="Год" placeholder="Введи год" value={year} onChange={e=>guess(e.target.value)}/>{year&&<p>{+year===events[i][0]?"Верно!":+year<events[i][0]?"Позже":"Раньше"}</p>}</>:<>
 <HistoryMap index={i} select={set} events={events}/>
 <Pick list={events.map(e=>e[0])} value={i} set={set}/>
 {i>0&&<p>После события «{events[i-1][1]}» прошло лет по шкале — {events[i][0]-events[i-1][0]}.</p>}</>}
 <button onClick={()=>{guess("");set((i+1)%events.length)}}>Следующее событие</button></>
}
const cities=[["Душанбе",38.56,68.77],["Токио",35.68,139.69],["Каир",30.04,31.24],["Лима",-12.05,-77.04],["Сидней",-33.87,151.21],["Лондон",51.51,-.13]];
function Globe({lite}){
 const [angle,turn]=useState(69),[i,pick]=useState(0),[dots,load]=useState(null);
 const ref=useRef(null);
 useEffect(()=>{import("./land10.json").then(m=>load(m.default)).catch(()=>load([]))},[]);
 useEffect(()=>{
 const c=ref.current.getContext("2d"),rad=Math.PI/180;
 c.clearRect(0,0,440,440);
 const g=c.createRadialGradient(135,95,5,220,220,216);
 g.addColorStop(0,"#216695");g.addColorStop(1,"#0e1d40");
 c.fillStyle=g;c.beginPath();c.arc(220,220,215,0,7);c.fill();
 function dot(lat,lon,r){
 const y=lat*rad,x=(lon-angle)*rad;
 if(Math.cos(x)<0)return;
 c.beginPath();c.arc(220+212*Math.cos(y)*Math.sin(x),220-212*Math.sin(y),r,0,7);c.fill();
 }
 c.fillStyle="#85e4cc";
 if(dots)for(let j=0;j<dots.length;j+=lite?4:2)dot(dots[j],dots[j+1],lite?4:2.5);
 c.fillStyle="#ffad41";dot(cities[i][1],cities[i][2],7);
 },[angle,i,lite,dots]);
 return <><canvas width="440" height="440" ref={ref} {...drag(turn)} aria-label="Вращаемый глобус"/>
 {!dots?<p>Загрузка карты…</p>:!dots.length&&<p>Карта недоступна. Обнови страницу.</p>}
 <Range title="Долгота центра, °" min={-180} max={180} value={angle} set={turn}/>
 <Pick list={cities.map(a=>a[0])} value={i} set={k=>{pick(k);turn(Math.round(cities[k][2]))}}/>
 <p>{cities[i][0]} · широта {cities[i][1]}° · долгота {cities[i][2]}° · <a href="https://www.naturalearthdata.com/downloads/110m-physical-vectors/110m-land/">Natural Earth</a></p></>
}
function Circuit(){
 const [parallel,pick]=useState(0),[v,set]=useState(12),[a,first]=useState(4),[b,second]=useState(8),[on,toggle]=useState(true);
 const r=parallel?a*b/(a+b):a+b,current=on?v/r:0;
 return <><Pick list={["Последовательно","Параллельно"]} value={parallel} set={pick}/>
 <svg viewBox="0 0 360 190" fill="none" stroke={on?"#79ebd4":"#9ca6c5"} strokeWidth="3">
 <path d={"M30 85V40H65L100 "+(on?40:14)+"M100 40H325V160H30V97M10 85H50M20 97H40"}/>
 {parallel?<><path d="M145 40V104H285V40"/><rect x="180" y="27" width="70" height="26" fill="#253958"/><rect x="180" y="91" width="70" height="26" fill="#253958"/></>:<><rect x="116" y="27" width="70" height="26" fill="#253958"/><rect x="216" y="27" width="70" height="26" fill="#253958"/></>}
 <g stroke="none" fill="white" textAnchor="middle"><text x={parallel?215:151} y="46">{a} Ω</text><text x={parallel?215:251} y={parallel?110:46}>{b} Ω</text><text x="66" y="98">{v} В</text></g></svg>
 <button onClick={()=>toggle(!on)}>{on?"Разомкнуть":"Замкнуть"}</button>
 <Range title="Напряжение, В" value={v} set={set} max={24}/><Range title="R₁, Ом" value={a} set={first} max={30}/><Range title="R₂, Ом" value={b} set={second} max={30}/>
 <p>R = {parallel?"R₁R₂ / (R₁ + R₂)":"R₁ + R₂"} ≈ {+r.toFixed(3)} Ом</p><h3>Ток · {+current.toFixed(3)} А</h3><p>Мощность · {+(v*current).toFixed(3)} Вт</p><Measures {...{parallel,a,b,v,current,on}}/></>
}
const notes=["До","Ре","Ми","Фа","Соль","Ля","Си"];
function Music(){
 const audio=useRef(null);
 const [target,ask]=useState(null),[msg,say]=useState("");
 useEffect(()=>()=>{audio.current?.close()},[]);
 async function play(n){
 try{
 const ctx=audio.current??=new AudioContext();
 await ctx.resume();
 const osc=ctx.createOscillator(),gain=ctx.createGain(),t=ctx.currentTime;
 osc.frequency.value=440*2**(([0,2,4,5,7,9,11][n]-9)/12);
 gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(.12,t+.03);gain.gain.exponentialRampToValueAtTime(.0001,t+.8);
 osc.connect(gain).connect(ctx.destination);osc.start();osc.stop(t+.82);
 }catch{say("Звук недоступен в этом браузере.")}
 }
 return <><p>Сыграй ноты первой октавы или попробуй узнать ноту на слух.</p>
 <div className="lab-keys">{notes.map((note,n)=><button key={n} onClick={()=>{play(n);if(target!==null){say(n===target?"Верно! "+note:"Попробуй ещё");if(n===target)ask(null)}else say(note)}}>{note}</button>)}</div>
 <button onClick={()=>{const n=Math.floor(Math.random()*7);ask(n);say("Какая нота звучит?");play(n)}}>Угадай ноту</button>
 {target!==null&&<button onClick={()=>play(target)}>Повторить звук</button>}<p role="status">{msg}</p></>
}
const tools=[Elements,Geometry,Micro,Anatomy,Timeline,Globe,Circuit,Music,Museum,Solar,Physics,Budget,Reading,Critical,Moon];
const labels=["Таблица Менделеева","Геометрия в 3D","Микроскоп","Анатомия","Карта и шкала истории","Глобус","Электрические цепи","Музыкальный тренажёр","Виртуальный музей", "Солнечная система", "Законы движения", "Финансовая грамотность", "Скорочтение", "Критическое мышление", "Фазы Луны"]
export default function Subjects(){
 const [params,set]=useSearchParams();
 const index=Number(params.get("tab")),i=Number.isInteger(index)&&index>=0&&index<tools.length?index:0;
 const [lite,toggle]=useState(()=>reducedMotionQuery().matches||navigator.deviceMemory<=4);
 const Tool=tools[i];
 return <section className="subjects"><h1>Интерактивные предметы</h1><Link to="/astronomy">Астрономия · Планеты в 3D →</Link>
 <label><input type="checkbox" checked={lite} onChange={()=>toggle(!lite)}/> Облегчённый режим</label>
 <Pick list={labels} value={i} set={n=>set({tab:n})}/>
 <article><h2>{labels[i]}</h2><Tool lite={lite}/></article></section>
}
