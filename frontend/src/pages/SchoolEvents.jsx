import {useEffect,useState} from "react";
import {api} from "../api/client";
import QRCode from "qrcode";

export function Verify({code}){
 const [info,set]=useState();
 const [qr,image]=useState("");
 useEffect(()=>{
  let active=true;
  api("/school/diploma/"+encodeURIComponent(code)+"/",{auth:false}).then(d=>{
   if(active)set(d);
  }).catch(e=>{if(active)set({error:e.status===404?"Диплом не найден":"Проверка недоступна. Повтори позже."})});
  QRCode.toDataURL(location.href,{width:180}).then(s=>{if(active)image(s)}).catch(()=>{});
  return ()=>{active=false};
 },[code]);
 return <section className="career school"><article className="career-card school-certificate">
 <strong>DeepStep · Проверка диплома</strong>
 {!info?<p>Проверяем запись…</p>:info.error||info.revoked?<h2>{info.error||"Диплом отозван"}</h2>:<>
 <h1>{info.title}</h1><h2>{info.learner}</h2>
 <p>Выдал пользователь {info.issuer} · {info.center}</p>
 <p>{new Date(info.issued).toLocaleDateString()} · Действующий диплом класса</p>
 {qr&&<img src={qr} alt="QR для проверки диплома"/>}
 <p>{code}</p><button onClick={()=>window.print()}>Печать / PDF</button>
 </>}
 </article></section>;
}

export function Students({members,all=false}){
 return <label>{all?"Кому выдать":"Ученик"}<select name={all?"assigned":"username"} required={!all}>
 <option value="">{all?"Весь класс":"Выбери ученика"}</option>
 {members.map(n=><option key={n}>{n}</option>)}</select></label>;
}

export default function Events({data,group,act,submit,busy}){
 const teacher=group.teacher;
 return <>
 <details className="career-card"><summary>✦ Межшкольные олимпиады · {data.cups.length}</summary>
 {teacher&&<>
 <form onSubmit={submit("joincup")}><label>Код от организатора<input name="code" required maxLength={36}/></label>
 <button disabled={busy}>Подключить класс</button></form>
 <form onSubmit={submit("cup")}><label>Название олимпиады<input name="title" maxLength={120} required/></label>
 <label>До 20 строк по образцу «вопрос | ответ»<textarea name="text" required maxLength={5000} placeholder="Столица Таджикистана | Душанбе"/></label>
 <p>До 200 символов на ответ. Проверка по точному совпадению без учёта регистра.</p>
 <button disabled={busy}>Создать олимпиаду</button></form></>}
 {!teacher&&!data.cups.length&&<p>Пока нет олимпиад. Класс подключает преподаватель.</p>}
 {data.cups.map(c=><article className="school-class" key={c.code}>
 <h3>{c.title}</h3><p>Классов · {c.teams}   Вопросов · {c.questions.length}</p>
 {c.closed?<>
 <strong>Итоги по среднему баллу</strong>
 {c.points!=null&&<p>Твой результат · {c.points} из {c.questions.length}</p>}
 {!c.table.length&&<p>Нет ответов</p>}
 {c.table.map((row,i)=><p key={i}>{row.classdesk__center} {row.title} · {row.mean.toFixed(2)} · участников {row.count}</p>)}
 </>:teacher?<>
 <label>Передай код преподавателю другого класса<input readOnly value={c.code} onFocus={e=>e.target.select()}/></label>
 {c.host&&<button disabled={busy} onClick={()=>{if(window.confirm("Завершить олимпиаду для всех классов?"))act("closecup",{code:c.code})}}>Завершить и показать итоги</button>}
 </>:c.played?<p>Ответы приняты. Результат появится после завершения.</p>:
 <form onSubmit={e=>{e.preventDefault();act("compete",{code:c.code,solutions:new FormData(e.currentTarget).getAll("solution")})}}>
 {c.questions.map((q,i)=><label key={i}>{i+1}. {q}<input required maxLength={200} name="solution"/></label>)}
 <button disabled={busy}>Сдать · одна попытка</button></form>}
 </article>)}
 </details>
 <details className="career-card"><summary>◇ Дипломы · {data.diplomas.length}</summary>
 {teacher&&<form onSubmit={submit("award")}><Students members={data.members}/>
 <label>За что вручается диплом<input name="title" maxLength={120} required/></label>
 <p>По ссылке будут видны имена аккаунтов ученика и учителя, центр, дата и достижение.</p>
 <button disabled={busy}>Выдать диплом</button></form>}
 {data.diplomas.map(d=><div key={d.code} className="school-class">
 <strong>{d.learner__username} · {d.title}</strong>
 {d.revoked?"Отозван":<><a href={"/school?diploma="+d.code} target="_blank" rel="noreferrer">Открыть диплом и QR-код ↗</a>
 {teacher&&<button disabled={busy} onClick={()=>{if(window.confirm("Отозвать диплом?"))act("withdraw",{code:d.code})}}>Отозвать</button>}</>}
 </div>)}
 {!teacher&&!data.diplomas.length&&<p>Здесь появятся дипломы от преподавателя.</p>}
 </details></>;
}