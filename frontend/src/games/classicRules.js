import {Chess} from "chess.js";

export const range=n=>Array.from({length:n},(_,i)=>i);
export function shuffle(items){
 const a=[...items];
 for(let i=a.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1));
  [a[i],a[j]]=[a[j],a[i]];
 }
 return a;
}
const diagonals=[[1,1],[1,-1],[-1,1],[-1,-1]];
const straight=[[1,0],[-1,0],[0,1],[0,-1]];
const cell=(x,y,n)=>x>=0&&x<n&&y>=0&&y<n?y*n+x:-1;

export function draughts(){
 const board=range(64).map(i=>(i%8+(i>>3))%2?(i<24?-1:i>=40?1:0):0);
 return {board,turn:1,chain:null,taken:[],quiet:0,seen:{[board.join()+":1"]:1}};
}
export function jumps(s){
 const moves=[];
 s.board.forEach((p,i)=>{
  if(p*s.turn<=0||(s.chain!=null&&i!==s.chain))return;
  const king=Math.abs(p)===2;
  for(const [dx,dy] of diagonals){
   let victim=null;
   for(let step=1;step<8;step++){
    const to=cell(i%8+step*dx,(i>>3)+step*dy,8);
    if(to<0||s.taken.includes(to))break;
    const q=s.board[to];
    if(q){
     if(victim!==null||q*s.turn>0||(!king&&step>1))break;
     victim=to;
    }else{
     if(victim!==null||king||dy===-s.turn)moves.push({from:i,to,victim});
     if(!king)break;
    }
   }
  }
 });
 const captures=moves.filter(m=>m.victim!==null);
 return captures.length||s.chain!=null?captures:moves;
}
export function jump(s,{from,to,victim}){
 const board=s.board.slice(),p=board[from];
 board[from]=0;
 board[to]=(s.turn===1?to<8:to>=56)?2*s.turn:p;
 const taken=victim===null?[]:[...s.taken,victim];
 const mid={...s,board,taken,chain:to};
 if(taken.length&&jumps(mid).length)return mid;
 taken.forEach(i=>{board[i]=0});
 const turn=-s.turn,key=board.join()+":"+turn;
 const quiet=taken.length||Math.abs(p)===1?0:s.quiet+1;
 const seen=quiet?{...s.seen,[key]:(s.seen[key]||0)+1}:{[key]:1};
 const next={board,turn,quiet,seen,chain:null,taken:[]};
 if(!jumps(next).length)next.winner=s.turn;
 else if(quiet>=30||seen[key]>=3)next.draw=true;
 return next;
}

export const onCross=(x,y)=>cell(x,y,14)>=0&&((x>=3&&x<=10)||(y>=3&&y<=10));
const forward=[[0,-1],[1,0],[0,1],[-1,0]];
export function four(){
 const board=Array(196).fill(null);
 forward.forEach((_,side)=>{
  for(let i=0;i<8;i++)for(let j=0;j<2;j++){
   const a=i+3;
   const at=[(13-j)*14+a,a*14+j,j*14+13-a,(13-a)*14+13-j][side];
   board[at]={side,piece:j?"P":"RNBQKBNR"[i]};
  }
 });
 return {board,turn:0,alive:[0,1,2,3],quiet:0};
}
export function crossMoves(s){
 const moves=[];
 s.board.forEach((p,i)=>{
  if(!p||p.side!==s.turn)return;
  const x=i%14,y=Math.floor(i/14);
  const add=(a,b)=>{if(onCross(a,b)&&s.board[b*14+a]?.side!==p.side)moves.push({from:i,to:b*14+a})};
  if(p.piece==="P"){
   const [dx,dy]=forward[p.side];
   if(!s.board[(y+dy)*14+x+dx]){
    add(x+dx,y+dy);
    if([y===12,x===1,y===1,x===12][p.side]&&!s.board[(y+dy*2)*14+x+dx*2])add(x+dx*2,y+dy*2);
   }
   for(const d of [-1,1]){
    const a=x+dx+d*dy,b=y+dy+d*dx;
    if(s.board[b*14+a])add(a,b);
   }
  }else if(p.piece==="N"){
   for(const [a,b] of diagonals){add(x+a,y+b*2);add(x+a*2,y+b)}
  }else{
   const dirs=p.piece==="B"?diagonals:p.piece==="R"?straight:[...diagonals,...straight];
   for(const [dx,dy] of dirs){
    for(let a=x+dx,b=y+dy;onCross(a,b);a+=dx,b+=dy){
     add(a,b);
     if(p.piece==="K"||s.board[b*14+a])break;
    }
   }
  }
 });
 return moves;
}
export function crossPlay(s,{from,to}){
 const p=s.board[from],target=s.board[to];
 const eliminated=target?.piece==="K"?target.side:-1;
 const board=s.board.map(q=>q?.side===eliminated?null:q);
 board[from]=null;
 const promote=p.piece==="P"&&[to<84,to%14>=8,to>=112,to%14<=5][p.side];
 board[to]=promote?{...p,piece:"Q"}:p;
 const alive=s.alive.filter(side=>side!==eliminated);
 const next={board,alive,turn:s.turn,quiet:target||p.piece==="P"?0:s.quiet+1};
 if(alive.length===1)return {...next,finished:true};
 for(let i=1;i<=4;i++){
  next.turn=(s.turn+i)%4;
  if(alive.includes(next.turn)&&crossMoves(next).length)return {...next,draw:next.quiet>=100};
 }
 return {...next,draw:true};
}

export function tournament(players){
 const games=[];
 players.forEach((_,a)=>players.forEach((_,b)=>{
  if(a<b)games.push({pair:(b-a)%2?[a,b]:[b,a],moves:[]});
 }));
 return {players,games,round:0};
}
export function replay(game){
 const chess=new Chess();
 game.moves.forEach(move=>chess.move(move));
 return chess;
}
export function advance(s,move){
 const game=s.games[s.round];
 if(!game||game.result)return s;
 const chess=replay(game);
 const moves=game.moves.slice();
 let result;
 if(move==="resign")result=chess.turn()==="w"?[0,1]:[1,0];
 else if(move==="draw")result=[.5,.5];
 else{
  moves.push(chess.move(move).san);
  if(chess.isCheckmate())result=chess.turn()==="w"?[0,1]:[1,0];
  else if(chess.isDraw())result=[.5,.5];
 }
 const games=s.games.slice();
 games[s.round]={...game,moves,result};
 return {...s,games,round:s.round+(result?1:0)};
}
export function standings(s){
 const rows=s.players.map(name=>({name,points:0,played:0}));
 for(const game of s.games)if(game.result)game.pair.forEach((i,k)=>{rows[i].points+=game.result[k];rows[i].played++});
 return rows.sort((a,b)=>b.points-a.points);
}
export function sudoku(){
 const digits=shuffle(range(9)).map(i=>i+1);
 const order=()=>shuffle([0,1,2]).flatMap(g=>shuffle([0,1,2]).map(i=>g*3+i));
 const rows=order(),cols=order();
 const seed="530070000600195000098000060800060003400803001700020006060000280000419005000080079";
 const answer="534678912672195348198342567859761423426853791713924856961537284287419635345286179";
 const map=src=>rows.flatMap(r=>cols.map(c=>digits[Number(src[r*9+c])-1]||0));
 return {fixed:map(seed),solution:map(answer),values:map(seed)};
}
export function fleet(){
 const ships=[],blocked=new Set();
 for(const len of [4,3,3,2,2,2,1,1,1,1]){
  const options=[];
  for(const i of range(100))for(const [dx,dy] of [[0,1],[1,0]]){
   const cells=range(len).map(k=>cell(i%10+k*dx,Math.floor(i/10)+dy*k,10));
   if(cells.every(n=>n>=0&&!blocked.has(n)))options.push(cells);
  }
  if(!options.length)return fleet();
  const ship=options[Math.floor(Math.random()*options.length)];
  ships.push(ship);
  for(const n of ship)for(const [dx,dy] of [...diagonals,...straight,[0,0]])blocked.add(cell(n%10+dx,Math.floor(n/10)+dy,10));
 }
 return ships;
}
export function naval(){return {mine:fleet(),enemy:fleet(),shots:[],incoming:[]}}
export function fire(s,i){
 if(s.done||s.shots.includes(i))return s;
 const shots=[...s.shots,i],incoming=s.incoming.slice();
 const lost=(ships,hits)=>ships.flat().every(n=>hits.includes(n));
 if(!s.enemy.flat().includes(i)){
  for(const n of shuffle(range(100).filter(k=>!incoming.includes(k)))){
   incoming.push(n);
   if(!s.mine.flat().includes(n)||lost(s.mine,incoming))break;
  }
 }
 return {...s,shots,incoming,done:lost(s.enemy,shots)?"Победа":lost(s.mine,incoming)?"Поражение":null};
}

export const puzzles=[
 "f3 e5 g4","e4 e5 Bc4 Nc6 Qh5 Nf6","e4 f6 d4 g5","e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 Bxd1 Bxf7+ Ke7",
 "e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5 Nxf7 Qxg2 Rf1 Qxe4+ Be2",
 "d4 f5 e4 g5","e4 e5 Qf3 Nc6 Bc4 d6","g4 d5 f3 e5 a3"
].map(line=>line.split(" "));
