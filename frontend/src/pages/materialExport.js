export function download(blob,name){
  const a=document.createElement("a");
  a.href=URL.createObjectURL(blob);a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}

function escape(text){
  return text.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
}

export function exportSlides(title,slides){
  const html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+escape(title)+'</title><style>body{margin:0;background:#0e132e;color:white;font:clamp(20px,4vw,60px)/1.35 system-ui}section{box-sizing:border-box;min-height:100svh;padding:8%;overflow-wrap:anywhere;background:radial-gradient(circle at top right,#473484,transparent 65%);break-after:page}small,a{color:#96eed7}nav{display:flex;gap:2em;font-size:20px}@media print{nav{display:none}body{background:white;color:black;font-size:24px}section{background:none}}</style>'+
    slides.map((s,i)=>'<section id="s'+i+'"><small>'+escape(title)+' · '+(i+1)+' / '+slides.length+'</small><p>'+escape(s)+'</p><nav>'+(i?'<a href="#s'+(i-1)+'">← Назад</a>':'')+(i+1<slides.length?'<a href="#s'+(i+1)+'">Далее →</a>':'')+'</nav></section>').join("");
  download(new Blob([html],{type:"text/html"}),"deepstep-slides.html");
}

