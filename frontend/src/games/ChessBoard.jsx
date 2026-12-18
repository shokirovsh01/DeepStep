import {reducedMotionQuery} from "../motion";
import {useState,useEffect,useRef,useLayoutEffect} from "react";
import Sculpture from "./Sculpture";
import { useI18n } from "../context/useI18n";
import "./chessBoard.css";
import "./chessStudio.css";

const PIECES = { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" };

export default function ChessBoard({ overlay=null, controls=false, game, selected, moves, lastMove, disabled, flipped = false, onSquare, onPlay, onPromote, waiting=false, ply=0, side=game.turn() }) {
  const { t } = useI18n();
  const files = flipped ? "hgfedcba" : "abcdefgh";
  const rows = game.board();
  if (flipped) {
    rows.reverse();
    rows.forEach((row) => row.reverse());
  }

  const board=useRef(null), drag=useRef(null), suppress=useRef(false);
  const [theme,setTheme]=useState(()=>localStorage.getItem("ds-board")||"lagoon");
  const [style,setStyle]=useState(()=>localStorage.getItem("ds-men")||"ivory");
  const [ship,fly]=useState(()=>localStorage.getItem("ds-cockpit")==="on");
  const [plan,queue]=useState(null);
  const consumed=useRef(null);
  const fen=game.fen();
  const previousFen=useRef(fen);
  const blocked=disabled&&!waiting;
  const from=waiting?plan?.from:selected;

  useLayoutEffect(()=>{
    const changed=previousFen.current!==fen;
    previousFen.current=fen;
    if(!changed)return;
    clearDrag();
    if(!lastMove || reducedMotionQuery().matches)return;
    const to=board.current.querySelector('[data-square="'+lastMove.to+'"] .chess-piece');
    if(!to || game.get(lastMove.from))return;
    const sign=flipped?-1:1;
    const dx=sign*(lastMove.from.charCodeAt(0)-lastMove.to.charCodeAt(0));
    const dy=sign*(lastMove.to[1]-lastMove.from[1]);

    to.classList.add("moving");
    const motion=to.animate([{transform:"translate("+dx*100+"%,"+dy*100+"%)"},{transform:"none"}],{duration:195,easing:"ease-out"});
    motion.onfinish=()=>to.classList.remove("moving");
  },[fen,flipped,game,lastMove]);

  useEffect(()=>{
    if(!plan || waiting || blocked || consumed.current===plan)return;
    consumed.current=plan;
    queue(null);
    if(!plan.to || ply!==plan.ply+1 || game.turn()!==side)return;
    const move=game.moves({square:plan.from,verbose:true}).find(m=>m.to===plan.to && (!m.promotion||m.promotion==="q"));
    if(move)onPlay(move);
  },[plan,waiting,blocked,ply,game,side,onPlay]);

  function choose(a,b){
    if(waiting){
      if(!a || game.get(b)?.color===side){
        queue(game.get(b)?.color===side && a!==b ? {from:b,ply}:null);
      }else queue({from:a,to:b,ply});
    }else if(a){
      const options=game.moves({square:a,verbose:true}).filter(m=>m.to===b);
      if(options.length>1)onPromote(options);
      else if(options.length)onPlay(options[0]);
    }else onSquare(b);
  }
  function clearDrag(){
    const d=drag.current;
    if(!d)return;
    d.node.style.transform="";
    d.cell.classList.remove("lifting");
    d.target?.classList.remove("landing");
    drag.current=null;
  }
  function start(e,square,piece){
    suppress.current=false;
    if(blocked||!e.isPrimary||e.button!==0||piece?.color!==side)return;
    const cell=e.currentTarget;
    cell.setPointerCapture(e.pointerId);
    drag.current={square,cell,node:cell.querySelector(".chess-piece"),id:e.pointerId,x:e.clientX,y:e.clientY};
  }
  function slide(e){
    const d=drag.current;
    if(!d||d.id!==e.pointerId)return;
    const x=e.clientX-d.x,y=e.clientY-d.y;
    if(!d.moved&&Math.hypot(x,y)<5)return;
    d.moved=true;
    suppress.current=true;
    d.cell.classList.add("lifting");
    d.node.style.transform="translate("+x+"px,"+y+"px) scale(1.15)";
    d.target?.classList.remove("landing");
    const target=document.elementFromPoint(e.clientX,e.clientY)?.closest("[data-square]");
    d.target=board.current.contains(target)?target:null;
    d.target?.classList.add("landing");
  }
  function release(e){
    const d=drag.current;
    if(!d||e.pointerId!==d.id)return;
    slide(e);
    const to=d.target?.dataset.square;
    clearDrag();
    if(d.moved&&to&&to!==d.square&&!blocked)choose(d.square,to);
  }
  return <>
    <div className="chess-custom">
      <label>Доска <select value={theme} onChange={e=>{setTheme(e.target.value);localStorage.setItem("ds-board",e.target.value)}}>
        <option value="lagoon">Лагуна</option><option value="walnut">Орех</option><option value="space">Космос</option><option value="ice">Лёд</option>
      </select></label>
      <label>Фигуры <select value={style} onChange={e=>{setStyle(e.target.value);localStorage.setItem("ds-men",e.target.value)}}>
        <option value="ivory">Фарфор</option><option value="imperial">Золото</option><option value="classic">Классика</option>
      </select></label>
      <button type="button" className="cc-flight" aria-pressed={ship} onClick={()=>{
        fly(!ship);localStorage.setItem("ds-cockpit",ship?"off":"on");
      }}>Корабль 3D</button>
    </div>
    <div className={ship?"cc-cockpit":""}>
    <div ref={board} data-theme-board={theme} onPointerMove={slide} onPointerUp={release} onPointerCancel={clearDrag}
      onLostPointerCapture={clearDrag} onKeyDown={e=>{if(e.key==="Escape")queue(null)}}
      className="chess-board relative grid aspect-square grid-cols-8 grid-rows-8 overflow-hidden rounded-xl"
      role="group" aria-label={t("games.chess")}>
      {rows.map((row, y) => row.map((piece, x) => {
        const rank = flipped ? y + 1 : 8 - y;
        const square = files[x] + rank;
        const dark = (x + y) % 2 === 1;
        const available = moves.some((move) => move.to === square);
        const previous = lastMove?.from === square || lastMove?.to === square;
        const description = piece
          ? square + " · " + t(piece.color === "w" ? "chess.white" : "chess.black") + " · " + t("chess.piece." + piece.type)
          : square;

        return (
          <button
            key={square}
            type="button"
            data-square={square}
            data-control={controls?Number(game.isAttacked(square,"w"))+2*Number(game.isAttacked(square,"b")):undefined}
            data-dark={dark}
            data-marked={Boolean(previous)}
            aria-label={description}
            aria-pressed={from === square}
            data-plan={waiting && (plan?.to===square || from===square)}
            data-draggable={!blocked && piece?.color===side}
            onPointerDown={e=>start(e,square,piece)}
            disabled={blocked}
            onClick={e=>{if(!suppress.current||!e.detail)choose(waiting?from:null,square)}}
            className="chess-square relative flex min-w-0 items-center justify-center leading-none focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            {x === 0 && <span aria-hidden="true" className="absolute left-0.5 top-0.5 text-[9px] font-bold sm:left-1 sm:top-1">{rank}</span>}
            {y === 7 && <span aria-hidden="true" className="absolute bottom-0.5 right-0.5 text-[9px] font-bold sm:bottom-1 sm:right-1">{files[x]}</span>}
            {piece && (
              <span aria-hidden="true" data-side={piece.color} className="chess-piece select-none">
                {style==="classic"?PIECES[piece.type]+"\uFE0E":<Sculpture piece={piece} style={style}/>}
              </span>
            )}
            {available && (
              <span aria-hidden="true" className={piece
                ? "pointer-events-none absolute inset-[9%] rounded-full border-4 border-amber-400"
                : "pointer-events-none absolute aspect-square w-1/4 rounded-full bg-slate-950/40"} />
            )}
          </button>
        );
      }))}
      {overlay}
    </div>
    </div>
    {waiting && <div className="chess-plan" role="status">{plan?.to?<button type="button" onClick={()=>queue(null)}>Предход {plan.from} → {plan.to} · Отменить ×</button>:"Можно поставить предход · превращение в ферзя"}</div>}
  </>;
}

export function PromotionPicker({ choices, onPick, onCancel, disabled = false }) {
  const { t } = useI18n();
  if (!choices.length) return null;

  return (
    <div className="space-y-2 rounded-2xl border border-indigo-400 p-4" role="group" aria-label={t("chess.promote")}>
      <p className="text-sm font-semibold">{t("chess.promote")}</p>
      <div className="flex flex-wrap gap-2">
        {choices.map((move) => (
          <button key={move.promotion} type="button" disabled={disabled} onClick={() => onPick(move)}
            aria-label={t("chess.piece." + move.promotion)} className="rounded-lg border border-slate-400 px-3 py-1 font-serif text-2xl">
            {PIECES[move.promotion]}
          </button>
        ))}
        <button type="button" onClick={onCancel} disabled={disabled} className="px-2 text-sm">
          {t("games.cancel")}
        </button>
      </div>
    </div>
  );
}

export function MoveHistory({ moves }) {
  const { t } = useI18n();
  if (!moves.length) return null;

  return (
    <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
      <h2 className="mb-2 text-sm font-semibold">{t("chess.moves")}</h2>
      <ol className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-sm sm:grid-cols-3">
        {moves.map((move, index) => (
          <li key={index}>{Math.floor(index / 2) + 1}{index % 2 ? "…" : "."} {move}</li>
        ))}
      </ol>
    </div>
  );
}


