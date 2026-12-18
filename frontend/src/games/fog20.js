export function moves(board,i){
 const piece=board[i],white=piece===piece.toUpperCase(),type=piece.toLowerCase();
 const x=i%8,y=Math.floor(i/8),out=[];
 const enemy=s=>s&&white!==(s===s.toUpperCase());
 if(type==="p"){
  const d=white?-8:8;
  if(!board[i+d]){
   out.push(i+d);
   if(y===(white?6:1)&&!board[i+2*d])out.push(i+2*d);
  }
  if(x&&enemy(board[i+d-1]))out.push(i+d-1);
  if(x<7&&enemy(board[i+d+1]))out.push(i+d+1);
  return out;
 }
 for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++){
  if(!a&&!b)continue;
  if(type==="n"?Math.abs(a*b)!==2:Math.max(Math.abs(a),Math.abs(b))>1)continue;
  if((type==="r"&&a*b)||(type==="b"&&(!a||!b)))continue;
  for(let u=x+a,v=y+b;u>=0&&u<8&&v>=0&&v<8;u+=a,v+=b){
   const j=v*8+u;
   if(!board[j]||enemy(board[j]))out.push(j);
   if(board[j]||type==="k"||type==="n")break;
  }
 }
 return out;
}
