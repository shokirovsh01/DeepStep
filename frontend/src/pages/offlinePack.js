import topics,{newExercise} from "./lessonBank";

export function pack(subject){
 const {lessons,name}=subject?topics[subject]:{name:"Все предметы",lessons:Object.values(topics).flatMap(t=>t.lessons)};
 const escape=value=>String(value).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
 const cards=lessons.map(l=>{
   let last;
   const exercises=Array.from({length:3},()=>{
     const ex=newExercise(l,last);last=ex.prompt;
     return `<form data-key="${escape(ex.answer)}"><p>${escape(ex.prompt)}</p><input required placeholder="Ответ"><button>Проверить</button><output></output><details><summary>Разбор</summary>${ex.ways.map(escape).join("<br>")}</details></form>`;
   });
   return `<article data-id="${escape(l.id)}"><h2>${escape(l.title)}</h2>${escape(l.theory)}${exercises.join("")}</article>`;
 });
 const html=`<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>DeepStep · ${escape(name)}</title><style>body{background:#0b1024;color:#edf3ff;font:17px/1.6 system-ui;max-width:760px;margin:auto;padding:16px}article{background:#192240;padding:18px;border-radius:20px;margin-bottom:16px}input,button{padding:10px;border-radius:12px;font:inherit;max-width:90%}button{background:#aff4eb}summary,output{color:#a4dafa}output{display:block}</style>
 <h1>DeepStep · ${escape(name)}</h1>Реши задание по теме, сохрани результаты и загрузи файл в раздел «Маршруты по предметам». <button id="export" disabled>Сохранить результаты</button>
 ${cards.join("")}<script>const done=new Set(),save=document.getElementById("export");save.onclick=()=>{const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([JSON.stringify({deepstepLessons:[...done]})],{type:"application/json"}));a.download="deepstep-results.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)};document.addEventListener("submit",e=>{e.preventDefault();const f=e.target;const v=f.querySelector("input").value.trim().replace(",",".");f.querySelector("output").textContent=v&&(v===f.dataset.key||Math.abs(Number(v)-Number(f.dataset.key))<0.00001)?"Верно!":"Попробуй ещё раз";if(f.querySelector("output").textContent==="Верно!"){done.add(f.closest("article").dataset.id);save.disabled=false;save.textContent="Сохранить результаты · "+done.size}})</script></html>`;
 const link=document.createElement("a");
 link.href=URL.createObjectURL(new Blob([html],{type:"text/html;charset=utf-8"}));
 link.download="DeepStep-"+(subject||"all")+".html";link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}