import {Chess, DEFAULT_POSITION} from "chess.js";

export const lessons=[
 ["Итальянская партия","e4 e5 Nf3 Nc6 Bc4","Слон на c4 атакует слабую пешку f7."],
 ["Испанская партия","e4 e5 Nf3 Nc6 Bb5","Слон давит на защитника пешки e5."],
 ["Сицилианская защита","e4 c5 Nf3 d6 d4 cxd4 Nxd4","Чёрные меняют фланговую пешку на центральную."],
 ["Ферзевый гамбит","d4 d5 c4","Подорви пешку d5 и борись за центр."],
 ["Защита Каро — Канн","e4 c6 d4 d5","Пешка c6 поддерживает продвижение d5."],
 ["Мат ладьёй","Ra8#","Отрежь короля ладьёй на восьмой горизонтали.","4k3/8/4K3/8/8/8/R7/8 w - - 0 1"],
 ["Мат ферзём","Qg7#","Подведи ферзя под защиту своего короля.","7k/8/5K2/8/8/8/6Q1/8 w - - 0 1"],
 ["Превращение","c8=Q+","Выбери ферзя и объяви шах.","7k/2P5/1K6/8/8/8/8/8 w - - 0 1"],
 ["Пешка и король","Kf7 h5 g7+ Kh7 g8=Q+","Поддержи пешку королём, затем преврати в ферзя.","7k/7p/4K1P1/8/8/8/8/8 w - - 0 1"]
];

export function replay(moves,start=DEFAULT_POSITION){
 const game=new Chess(start);
 for(const m of moves)game.move(m);
 return game;
}
export function downloadGame(match,game){
 if(match){
   game=replay(match.moves.map(m=>m.uci));
   game.setHeader("White",match.white_name);
   game.setHeader("Black",match.black_name);
   game.setHeader("Result",({w:"1-0",b:"0-1",draw:"1/2-1/2"})[match.result]);
 }else if(game.isGameOver())game.setHeader("Result",game.isCheckmate()?(game.turn()==="w"?"0-1":"1-0"):"1/2-1/2");
 const link=document.createElement("a");
 link.href=URL.createObjectURL(new Blob([game.pgn()],{type:"application/x-chess-pgn"}));
 link.download="DeepStep.pgn";
 link.click();
 setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
