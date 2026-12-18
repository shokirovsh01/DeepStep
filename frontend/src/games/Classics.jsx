import {useMemo,useState} from "react";
import {useParams} from "react-router-dom";
import {useAuth} from "../context/useAuth";
import ChessBoard,{PromotionPicker} from "./ChessBoard";
import {range,advance,replay,puzzles,standings,tournament,jumps,jump,draughts,four,crossMoves,crossPlay,onCross,sudoku,naval,fire} from "./classicRules";
import "./classics.css";

function Match({s,save,tactic}){
 const [selected,select]=useState(null),[choices,promote]=useState([]),[hint,show]=useState("");
 const match=tactic?{moves:puzzles[s.index]}:s.games[s.round];
 const moves=match?.moves;
 const game=useMemo(()=>moves?replay({moves}):null,[moves]);
 const side=game?.turn()==="w"?"Белые":"Чёрные";
 const legal=selected&&game?game.moves({square:selected,verbose:true}):[];
 function play(m){
  select(null);promote([]);
  if(tactic){
   if(m.san.endsWith("#")){save({...s,solved:[...new Set([...s.solved,s.index])]});show("Мат! "+m.san)}
   else show("Это не мат. Попробуй другой ход.");
  }else save(advance(s,m));
 }
 function square(sq){
  const options=legal.filter(m=>m.to===sq);
  if(options.length>1)promote(options);
  else if(options.length)play(options[0]);
  else select(game.get(sq)?.color===game.turn()?sq:null);
 }
 return <>
 {tactic?<><h3>Мат в один · {s.index+1}/{puzzles.length} · {side}</h3><p>Решено · {s.solved.length}</p></>:<>
 <h3>{match?"Партия "+(s.round+1)+" из "+s.games.length:"Итоги турнира"}</h3>
 <div className="classic-row">{standings(s).map(r=><strong key={r.name}>{r.name} · {r.points} б. ({r.played} игр)</strong>)}</div>
 {match&&<p>Белые — {s.players[match.pair[0]]} · Чёрные — {s.players[match.pair[1]]}. Ходят {side.toLowerCase()}{game.inCheck()?" · Шах":""}</p>}
 </>}
 {game&&<div className="classic-chess">
 <ChessBoard game={game} ply={moves.length} selected={selected} moves={legal} onSquare={square} onPlay={play} onPromote={promote} flipped={tactic&&game.turn()==="b"} disabled={!!choices.length}/>
 <PromotionPicker choices={choices} onPick={play} onCancel={()=>promote([])}/>
 </div>}
 {tactic?<><p role="status">{hint}</p><div className="classic-row">
 <button onClick={()=>show("Начни с поля "+game.moves({verbose:true}).find(m=>m.san.endsWith("#")).from)}>Подсказка</button>
 <button onClick={()=>{save({...s,index:(s.index+1)%puzzles.length});show("");select(null);promote([])}}>Следующая задача</button></div></>:
 <>{match&&<div className="classic-row"><button onClick={()=>{if(confirm("Оба игрока согласны на ничью?")){save(advance(s,"draw"));select(null);promote([])}}}>Ничья</button>
 <button onClick={()=>{if(confirm(side+" сдаются?")){save(advance(s,"resign"));select(null);promote([])}}}>Сдаться</button></div>}
 {s.games.map((g,i)=><details key={i}><summary>{g.pair.map(k=>s.players[k]).join(" — ")} · {g.result?.join(" : ")||(i===s.round?"Идёт":"Впереди")}</summary>{g.moves.join(" ")}</details>)}</>}
 </>
}
function Cup(props){
 if(props.s.players)return <Match {...props}/>;
 return <form onSubmit={e=>{
  e.preventDefault();
  const names=new FormData(e.currentTarget).getAll("player").map(n=>n.trim()).filter(Boolean);
  if(names.length<2||new Set(names.map(n=>n.toLowerCase())).size!==names.length)return alert("Введи от двух до шести разных имён.");
  props.save(tournament(names));
 }}>
 <p>Круговой турнир на одном устройстве. Победа — 1 балл, ничья — ½. При равенстве очков место делится.</p>
 {range(6).map(i=><input key={i} name="player" required={i<2} aria-label={"Игрок "+(i+1)} placeholder={"Игрок "+(i+1)} maxLength={24}/>)}
 <div className="classic-row"><button>Начать турнир</button></div></form>
}

const pieces={K:"♚",Q:"♛",R:"♜",B:"♝",N:"♞",P:"♟"};
function Grid({n,children}){
 return <div className="classic-grid" style={{"--n":n}}>{children}</div>
}
function Board({s,save,quad}){
 const [picked,select]=useState(null);
 const moves=quad?crossMoves(s):jumps(s),n=quad?14:8,from=s.chain??picked;
 const name=quad?["Коралловые","Голубые","Золотые","Зелёные"][s.turn]:s.turn===1?"Белые":"Чёрные";
 const done=s.finished||s.draw||s.winner;
 return <>
 <h3 role="status">{s.draw?"Ничья":s.winner?(s.winner===1?"Белые":"Чёрные")+" победили":s.finished?name+" победили":"Ход · "+name}</h3>
 <p>{quad?"Захвати королей соперников. Шаха и рокировки нет. На восьмой линии пешка становится ферзём.":"Взятие обязательно. Дамка ходит по всей диагонали."}</p>
 {!quad&&!done&&moves[0]?.victim!=null&&<strong>{s.chain!=null?"Продолжи взятие той же шашкой":"Обязательное взятие"}</strong>}
 <div className="classic-scroll"><Grid n={n}>{s.board.map((p,i)=>{
 const x=i%n,y=Math.floor(i/n);
 if(quad&&!onCross(x,y))return <span key={i}/>;
 const target=moves.find(m=>m.from===from&&m.to===i);
 const glyph=quad?(p?pieces[p.piece]:""):p?(Math.abs(p)===2?"♛":"●"):"";
 const color=quad?["#ff827f","#80ceff","#ffd363","#73ecaf"][p?.side]:p>0?"#fff":"#11142a";
 return <button key={i} aria-label={String.fromCharCode(97+x)+(n-y)+" "+glyph} disabled={!!done} data-dark={(x+y)%2} data-target={!!target} aria-pressed={i===from} style={{color,opacity:s.taken?.includes(i)?.4:1}} onClick={()=>{
 if(target){save(quad?crossPlay(s,target):jump(s,target));select(null)}
 else if(s.chain==null)select(moves.some(m=>m.from===i)?i:null);
 }}>{glyph}</button>
 })}</Grid></div>
 <details><summary>Правила этого режима</summary>{quad?"Ходы по часовой стрелке. У выбывшего снимаются все фигуры. Если ходов нет, игрок пропускает очередь. Ничья после 100 полуходов без взятия и движения пешки или если никто не может ходить.":"Взятие возможно назад. При проходе на последнюю линию продолжай бой как дамка. Ничья при троекратном повторении или 30 полуходах одними дамками без взятия."}</details>
 </>
}
function Nine({s,save}){
 const [pos,set]=useState(null),[check,test]=useState(false);
 const won=s.values.every((v,i)=>v===s.solution[i]);
 function put(n){if(pos==null||s.fixed[pos]||won)return;const values=s.values.slice();values[pos]=n;save({...s,values});test(false)}
 return <><p>Расставь числа от 1 до 9 без повторов в строках, столбцах и квадратах 3 × 3.</p>
 <Grid n={9}>{s.values.map((v,i)=><button key={i} aria-label={"Строка "+(1+Math.floor(i/9))+", столбец "+(1+i%9)} data-dark={(Math.floor(i/27)+Math.floor(i%9/3))%2} aria-pressed={pos===i} disabled={!!s.fixed[i]} data-error={check&&!!v&&v!==s.solution[i]} onClick={()=>set(i)} onKeyDown={e=>{if(/^[1-9]$/.test(e.key))put(+e.key);if(["Delete","Backspace"].includes(e.key))put(0)}}>{v||""}</button>)}</Grid>
 <div className="classic-row">{range(10).map(i=><button key={i} onClick={()=>put(i)}>{i||"Стереть"}</button>)}<button onClick={()=>test(true)}>Проверить</button></div>
 <p role="status">{won?"Судоку решено!":check?"Ошибок · "+s.values.filter((v,i)=>v&&v!==s.solution[i]).length:"Осталось · "+s.values.filter(v=>!v).length}</p></>
}
function Sea({s,save}){
 return <><p>У каждого флота 10 кораблей. Попадание даёт ещё один ход. Флоты расставлены автоматически.</p>
 <h3 role="status">{s.done||"Твой ход"} · Выстрелов {s.shots.length}</h3>
 <div className="classic-sea">{[true,false].map(enemy=>{
 const ships=enemy?s.enemy:s.mine,hits=enemy?s.shots:s.incoming;
 return <div key={String(enemy)}><p>{enemy?"Соперник":"Твой флот"} · Потоплено {ships.filter(ship=>ship.every(n=>hits.includes(n))).length}</p>
 <Grid n={10}>{range(100).map(i=>{
 const ship=ships.find(a=>a.includes(i)),fired=hits.includes(i);
 const mark=fired?ship?"×":"·":(!enemy||s.done)&&ship?"■":"";
 return <button key={i} aria-label={"АБВГДЕЖЗИК"[i%10]+(Math.floor(i/10)+1)+" "+mark} disabled={!enemy||fired||!!s.done} data-error={!!(ship&&fired)} onClick={()=>save(fire(s,i))}>{mark}</button>
 })}</Grid></div>
 })}</div></>
}

const grids=[
 [["КОСМОС","Пространство за пределами атмосферы"],["КОМЕТА","Небесное тело с хвостом"],["САТУРН","Шестая планета от Солнца"],["ОРБИТА","Путь спутника вокруг планеты"]],
 [["ШКОЛА","Место, где учатся дети"],["ШКАЛА","Деления измерительного прибора"],["ОЦЕНКА","Её ставят в журнал"],["АЛГЕБРА","Математика с буквенными выражениями"]],
 [["ПЛАНЕТА","Земля или Марс"],["ПЛЮС","Знак сложения"],["АТОМ","Частица химического элемента"],["НЕОН","Благородный газ в вывесках"]]
];
function Crossword({s,save}){
 const words=grids[s.index],n=words[0][0].length;
 const cells=Array(n*Math.max(...words.map(w=>w[0].length))).fill("");
 words.forEach(([word],i)=>[...word].forEach((c,j)=>{cells[i?(i-1)*2+j*n:j]=c}));
 const won=cells.every((c,i)=>!c||s.values[i]===c);
 return <><Grid n={n}>{cells.map((c,i)=>!c?<span key={i}/>:<input key={i} aria-label={"Буква "+(i+1)} value={s.values[i]||""} data-error={s.check&&!!s.values[i]&&c!==s.values[i]} onChange={e=>{
 const values={...s.values,[i]:e.target.value.toUpperCase().replace(/[^А-ЯЁ]/g,"").slice(-1)};
 save({...s,values,check:false});
 }}/>)}</Grid>
 {words.map(([,hint],i)=><p key={i}>{i?"↓ Столбец "+(2*i-1):"→ Первая строка"} · {hint}</p>)}
 <div className="classic-row"><button onClick={()=>save({...s,check:true})}>Проверить</button><button onClick={()=>save({index:(s.index+1)%grids.length,values:{}})}>Следующий кроссворд</button></div>
 <p role="status">{won?"Кроссворд решён!":s.check?"Осталось букв · "+cells.filter((c,i)=>c&&s.values[i]!==c).length:""}</p></>
}
const modes={
 cup:[Cup,()=>({})], tactics:[Match,()=>({index:0,solved:[]})], four:[Board,four], draughts:[Board,draughts],
 sudoku:[Nine,sudoku], sea:[Sea,naval], crossword:[Crossword,()=>({index:0,values:{}})]
};
export default function Classics(){
 const {gameId}=useParams(),{user,loading}=useAuth();
 const storage="deepstep.classics.1."+JSON.stringify([user?.username||null,gameId]);
 return loading?null:<Session key={storage} {...{storage,gameId}}/>
}
function Session({storage,gameId}){
 const [Game,init]=modes[gameId];
 const [s,set]=useState(()=>{try{return JSON.parse(localStorage.getItem(storage))||init()}catch{return init()}});
 const [round,reset]=useState(0),[error,warn]=useState(false);
 function save(next){
  set(next);
  try{localStorage.setItem(storage,JSON.stringify(next));warn(false)}catch{warn(true)}
 }
 return <div className="classic">
 <div className="classic-row"><small>{error?"Память недоступна. Игра сохранится только до обновления.":"Локальная игра · Без рейтинга · Ходы сохраняются в браузере"}</small>
 <button onClick={()=>{if(confirm("Начать заново? Текущий прогресс этого режима будет сброшен.")){save(init());reset(round+1)}}}>Заново</button></div>
 <Game key={round} s={s} save={save} tactic={gameId==="tactics"} quad={gameId==="four"}/>
 </div>
}
