self.onmessage=({data:{pattern,text,ignore}})=>{
 try{
  const re=new RegExp(pattern,ignore?"giu":"gu"),rows=[];
  for(const m of text.matchAll(re)){
   rows.push([m.index,m[0]]);
   if(rows.length===101)break;
  }
  self.postMessage({rows});
 }catch(e){self.postMessage({error:e.message})}
};