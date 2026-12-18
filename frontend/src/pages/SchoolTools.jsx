import {useEffect,useState} from "react";
import QRCode from "qrcode";
import {useSearchParams} from "react-router-dom";

function Code({ticket,id}){
 const [src,set]=useState("");
 useEffect(()=>{
  let active=true;
  QRCode.toDataURL(location.origin+"/school?group="+id+"&ticket="+encodeURIComponent(ticket),{width:300}).then(url=>{if(active)set(url)}).catch(()=>{if(active)set("")});
  return ()=>{active=false};
 },[id,ticket]);
 return <details><summary>QR для отметки на уроке</summary>
 {src?<img src={src} alt="QR для учеников" style={{maxWidth:"100%"}}/>:"Код недоступен"}
 <p>Покажи код классу. Срок действия — 2 минуты. Код обновляется автоматически.</p></details>;
}

function compare(rows){
 const texts=rows.map(a=>{
  const words=a.text.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
  return new Set(words.slice(2).map((_,i)=>words.slice(i,i+3).join(" ")));
 });
 const hits=[];
 texts.forEach((a,i)=>{
  if(a.size<6)return;
  for(let j=0;j<i;j++){
   const b=texts[j];
   if(b.size<6)continue;
   let same=0;
   for(const phrase of a)if(b.has(phrase))same++;
   const score=same/(a.size+b.size-same);
   if(score>=.5)hits.push(<p key={i+"-"+j}>{rows[i].learner__username} · {rows[j].learner__username} — {Math.round(score*100)}%</p>);
  }
 });
 return hits.length?hits:<p>Совпадений от 50% среди достаточно длинных ответов нет.</p>;
}

function Scores({data,teacher}){
 const [report,set]=useState(null);
 const marks=data.answers.filter(a=>a.mark);
 const names=teacher?data.members:[...new Set(marks.map(a=>a.learner__username))];
 return <details className="career-card"><summary>Итоговые оценки {teacher&&"и сложность заданий"}</summary>
 <p>Среднее по проверенным работам, округлённое до целого. Пропуски не учитываются.</p>
 {!names.length&&<p>Пока нет данных.</p>}
 {names.map(n=>{
 const list=marks.filter(a=>a.learner__username===n);
 const avg=list.reduce((s,a)=>s+a.mark,0)/list.length;
 return <p key={n}>{n} · {list.length?avg.toFixed(2)+" → "+Math.round(avg)+" из 5":"Нет оценок"}</p>;
 })}
 {teacher&&data.tasks.map(t=>{
 const rows=data.answers.filter(a=>a.task_id===t.id), graded=rows.filter(a=>a.mark);
 return <section key={t.id}><h3>{t.title}</h3>
 <p>Сдали {rows.length} из {t.assigned__username?1:names.length} · Проверено {graded.length}</p>
 {graded.length>0&&<p>Оценка ниже 4 у {Math.round(100*graded.filter(a=>a.mark<4).length/graded.length)}% проверенных</p>}
 {rows.length>1&&<button onClick={()=>set({id:t.id,result:compare(rows)})}>Сравнить ответы</button>}
 {report?.id===t.id&&<><p>Доля общих фраз из трёх слов. Нужно минимум шесть разных фраз. Совпадение само по себе не доказывает списывание.</p>{report.result}</>}
 </section>;
 })}
 </details>;
}

export default function SchoolTools({data,group,busy,act}){
 const [params]=useSearchParams();
 const ticket=params.get("ticket");
 const bells=data.bells||[];
 const teacher=group.teacher;
 const color={mint:"#76efd0",sky:"#9abfff",gold:"#ffd78d"}[data.accent];
 return <>
 <article className="career-card" style={{borderTop:"3px solid "+color,backgroundImage:"linear-gradient(110deg,"+color+"20,transparent)"}}>
 <h2>{group.center||group.title} · Звонки</h2>
 <div className="career-row">{bells.filter((_,i)=>i%2===0).map((start,i)=><span key={start}>{i+1}. {start} – {bells[i*2+1]}</span>)}</div>
 {!bells.length&&<p>Расписание пока не задано.</p>}
 {teacher&&<details><summary>Расписание и оформление класса</summary>
 <form key={bells.join()+data.accent} onSubmit={e=>{
 e.preventDefault();
 const f=new FormData(e.currentTarget);
 const times=f.getAll("bell").map(String);
 while(times.length&&!times.at(-1)&&!times.at(-2))times.splice(-2);
 if(times.some((t,i)=>!t||(i&&times[i-1]>=t)))return window.alert("Заполни пары по порядку без пересечений.");
 act("schedule",{bells:times,accent:f.get("accent")});
 }}>
 {Array.from({length:8},(_,i)=><div className="career-row" key={i}>{i+1}
 {[0,1].map(k=><label key={k}>{k?"Конец":"Начало"}<input name="bell" type="time" defaultValue={bells[i*2+k]||""}/></label>)}</div>)}
 <label>Цвет класса <select name="accent" defaultValue={data.accent}><option value="sky">Небо</option><option value="mint">Мята</option><option value="gold">Золото</option></select></label>
 <button disabled={busy}>Сохранить расписание</button></form></details>}
 {teacher&&data.ticket&&<Code ticket={data.ticket} id={group.id}/>}
 {!teacher&&(data.present?<p>Ты отмечен на уроке</p>:ticket&&group.lesson?<button disabled={busy} onClick={()=>act("checkin",{ticket})}>Отметиться на уроке</button>:ticket&&<p>Урок завершён</p>)}
 {teacher&&<details><summary>Посещаемость · последние 30 уроков</summary>
 {!data.roll?.length&&<p>Начни урок и покажи QR-код классу.</p>}
 {data.roll?.map(r=><p key={r.time}>{new Date(r.time).toLocaleString()} · {r.title} · {Object.values(r.people).join(", ")||"Нет отметок"}</p>)}</details>}
 </article>
 <Scores data={data} teacher={teacher} key={data.answers.map(a=>a.id+"-"+a.revision).join()}/>
 </>;
}