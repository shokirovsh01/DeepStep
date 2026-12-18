import {useMemo,useState} from "react";
import {Chess,DEFAULT_POSITION} from "chess.js";
import ChessBoard,{PromotionPicker} from "./ChessBoard";
import {lessons,replay,downloadGame} from "./studioChess";
import ChessClub from "./ChessClub";


function Overlay({arrows,flip}){
 function point(s){
   const x=s.charCodeAt(0)-97,y=8-Number(s[1]);
   return [(flip?7-x:x)*10+5,(flip?7-y:y)*10+5];
 }
 return <svg aria-hidden="true" className="cc-arrows" viewBox="0 0 80 80">
   <defs><marker id="cc-tip" markerWidth="4" markerHeight="4" refX="3" refY="2" orient="auto"><path d="M0 0L4 2 0 4Z" fill="#ff9812"/></marker></defs>
   {arrows.map(a=>{
     const [x,y]=point(a),[u,v]=point(a.slice(2));
     return <line key={a} x1={x} y1={y} x2={u} y2={v} stroke="#ff9812" strokeWidth="1.1" markerEnd="url(#cc-tip)"/>;
   })}
 </svg>;
}

export default function ChessStudio(){
 const [line,set]=useState([]),[ply,go]=useState(0),[start,initial]=useState(DEFAULT_POSITION);
 const [lesson,choose]=useState(null),[selected,pick]=useState(null),[promo,promote]=useState([]);
 const [arrows,draw]=useState([]),[pen,paint]=useState(false),[map,heat]=useState(false);
 const [flip,turn]=useState(false),[msg,say]=useState("");
 const [pgn,type]=useState(""),[tags,headers]=useState({});
 const game=useMemo(()=>replay(line.slice(0,ply),start),[line,ply,start]);
 const options=selected&&!pen?game.moves({square:selected,verbose:true}):[];
 const script=lesson?.[1].split(" ");
 function seek(n){
   go(n);pick(null);promote([]);draw([]);say("");
 }
 function reset(moves=[],fen=DEFAULT_POSITION,exercise=null,meta={}){
   set(moves);initial(fen);choose(exercise);headers(meta);seek(moves.length);paint(false);
 }
 function play(move){
   promote([]);
   if(script&&move.san!==script[ply]){say("Для этой линии нужен ход "+script[ply]);pick(null);return}
   set([...line.slice(0,ply),move.lan]);seek(ply+1);headers({});
 }
 function square(s){
   if(pen){
     if(!selected){pick(s);return}
     const a=selected+s;
     if(selected!==s)draw(arrows.includes(a)?arrows.filter(v=>v!==a):[...arrows.slice(-15),a]);
     pick(null);return;
   }
   const moves=options.filter(m=>m.to===s);
   if(moves.length>1)promote(moves);
   else if(moves.length)play(moves[0]);
   else pick(game.get(s)?.color===game.turn()&&s!==selected?s:null);
 }
 function parse(text){
   try{
     if(!text.trim()||text.length>60000)throw Error();
     const temp=new Chess();
     temp.loadPgn(text);
     const moves=temp.history({verbose:true});
     if(!moves.length||moves.length>400)throw Error();
     reset(moves.map(m=>m.lan),moves[0].before,null,temp.getHeaders());
     say("Загружено полуходов: "+moves.length);
   }catch{say("Проверь PGN. Нужна одна партия с 1–400 полуходами.")}
 }
 function save(){
   const copy=replay(line,start);
   for(const [k,v] of Object.entries(tags))copy.setHeader(k,v);
   downloadGame(null,copy);
 }
 const last=game.history({verbose:true}).at(-1);
 return <section className="cc-studio">
   <div>
     <div className="cc-row">
       <button aria-pressed={map} onClick={()=>heat(!map)}>Контроль</button>
       <button aria-pressed={pen} onClick={()=>{paint(!pen);pick(null)}}>Стрелки</button>
       <button onClick={()=>{draw([]);pick(null)}}>Стереть</button>
       <button onClick={()=>turn(!flip)}>Перевернуть</button>

     </div>
     {map&&<p>Бирюзовый — белые, розовый — чёрные, фиолетовый — обе стороны.</p>}
     {pen&&<p>Нажми начало и конец стрелки. Повтори для удаления.</p>}
     <div>
       <ChessBoard game={game} moves={options} selected={selected} flipped={flip} controls={map}
         disabled={!!promo.length||(!pen&&(game.isGameOver()||script?.length===ply))}
         side={pen?"none":game.turn()} onSquare={square} onPlay={play} onPromote={promote} lastMove={last}
         overlay={<Overlay arrows={arrows} flip={flip}/>}/>
     </div>
     <PromotionPicker choices={promo} onPick={play} onCancel={()=>promote([])}/>
     <div className="cc-row">
       <button disabled={!ply} onClick={()=>seek(0)}>В начало</button>
       <button disabled={!ply} onClick={()=>seek(ply-1)}>←</button>
       <span>{ply} / {line.length}</span>
       <button disabled={ply===line.length} onClick={()=>seek(ply+1)}>→</button>
       <button onClick={()=>reset()}>Новая доска</button>
     </div>
     <p role="status">{msg||(script&&script.length===ply?"Линия пройдена!":game.isCheckmate()?"Мат":game.isDraw()?"Ничья":(game.turn()==="w"?"Ход белых":"Ход чёрных")+(script?" · сыграй "+script[ply]:""))}</p>
     <p>{game.history().join(" ")}</p>
     <details><summary>Импорт и экспорт PGN</summary>
       <p>Одна партия, основная линия без комментариев. Экспортируется вся линия.</p>
       <textarea placeholder="1. e4 e5 2. Nf3" aria-label="PGN" value={pgn} maxLength={60000} onChange={e=>type(e.target.value)}/>
       <input aria-label="Файл PGN" type="file" accept=".pgn,.txt" onChange={async e=>{
         const file=e.target.files[0];if(!file)return;
         if(file.size>60000)return say("Файл больше 60 КБ");
         try{const text=await file.text();type(text);parse(text)}catch{say("Не удалось прочитать файл")}
       }}/>
       <button onClick={()=>parse(pgn)}>Загрузить PGN</button>
       <button disabled={!line.length} onClick={save}>Скачать PGN</button>
     </details>
   </div>
   <aside>
     <h3>Дебюты и эндшпили</h3>
     <select aria-label="Упражнение" value={lesson?lessons.indexOf(lesson):""} onChange={e=>{
       const row=lessons[e.target.value];reset([],row?.[3],row);
     }}><option value="">Свободный анализ</option>
       {lessons.map(([title],i)=><option key={title} value={i}>{i<5?"Дебют":"Эндшпиль"} · {title}</option>)}
     </select>
     {lesson&&<><p>{lesson[2]}</p><button onClick={()=>reset([],lesson[3],lesson)}>Повторить</button></>}
     <ChessClub position={start===DEFAULT_POSITION&&ply<=400?{moves:line.slice(0,ply),arrows}:null}
       load={study=>{reset(study.moves);draw(study.arrows)}}/>
   </aside>
 </section>;
}
