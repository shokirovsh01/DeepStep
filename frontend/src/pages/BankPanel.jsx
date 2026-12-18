import {useEffect, useState} from "react";
import {api} from "../api/client";
import {QuestionEditor} from "../components/QuestionEditor";

const path = "/practice/bank-admin/";
const filters = {all:"Все", duplicate:"Совпадения", answers:"Варианты ответа", explanation:"Без объяснения", unchecked:"Без отметки проверки"};

export default function BankPanel(){
  const [query, setQuery] = useState({q:"", issue:"all", page:1});
  const [data, setData] = useState(null);
  const [categories,setCategories] = useState([]);
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, warn] = useState("");
  const [notice, say] = useState("");

  useEffect(()=>{
    const c = new AbortController();
    api(path+"?"+new URLSearchParams(query), {signal:c.signal}).then(result=>{
      if (!c.signal.aborted) {setData(result);setCategories(result.categories)}
    }).catch(()=>{if(!c.signal.aborted) warn("Не удалось загрузить банк вопросов.")});
    return ()=>c.abort();
  },[query]);

  function load(next){
    setData(null);
    warn("");
    setQuery({...next});
  }
  async function save(e){
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    warn("");
    try {
      await api(path+draft.bank_id+"/",{method:"PATCH",body:draft});
      say("Вопрос №"+draft.bank_id+" сохранён и отмечен как проверенный.");
      setDraft(null);
      load(query);
    }catch(err){
      warn(err.data?.detail || err.data?.options?.[0] || "Проверь заполнение полей и варианты ответа.");
    }finally{setBusy(false)}
  }

  return <section className="stats-card space-y-4 rounded-2xl p-4 sm:p-6" aria-label="Банк вопросов">
    <h2 className="font-bold text-xl">Банк вопросов</h2>
    <p className="text-sm">Сравниваем формулировки внутри предмета без учёта регистра и лишних пробелов. Совпадения требуют ручной проверки.</p>
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {draft ? <form className="space-y-3" onSubmit={save}>
      <h3>{draft.subject} · №{draft.bank_id}</h3>
      <QuestionEditor item={draft} change={setDraft} bank/>
      <p>Проверь правильный ответ и объяснение. Изменения затронут исходный вопрос в банке.</p>
      <div className="flex flex-wrap gap-3">
        <button className="gradient-btn rounded-xl p-3" disabled={busy}>Сохранить и подтвердить</button>
        <button className="choice-pill" type="button" disabled={busy} onClick={()=>{setDraft(null);load(query)}}>Отменить и обновить</button>
      </div>
    </form> : <>
      <form className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]" onSubmit={e=>{
        e.preventDefault();
        const values = new FormData(e.currentTarget);
        const next = {q:values.get("q").trim(),issue:"all",page:1};
        if(values.get("category"))next.category=values.get("category");
        say("");load(next);
      }}>
        <input className="min-w-0 rounded-xl border p-3" name="q" maxLength={150} placeholder="Текст или #123" aria-label="Найти вопрос"/>
        <select className="min-w-0 rounded-xl border p-3" name="category" aria-label="Предмет">
          <option value="">Все предметы</option>
          {categories.map(([id,name])=><option key={id} value={id}>{name}</option>)}
        </select>
        <button className="choice-pill">Найти</button>
      </form>
      {!data && !error && <p role="status">Проверяю вопросы…</p>}
      {data && <>
        <div className="flex flex-wrap gap-2">{Object.entries(filters).map(([key,label])=>
          <button key={key} type="button" className="choice-pill" aria-pressed={query.issue===key}
            onClick={()=>load({...query,issue:key,page:1})}>{label} · {data.counts[key]}</button>)}</div>
        {!data.items.length && <p>По этим условиям вопросов нет.</p>}
        <ul className="grid gap-3">{data.items.map(item=><li key={item.bank_id} className="rounded-xl border border-slate-400/40 p-4 space-y-2 break-words">
          <small>{item.subject} · №{item.bank_id} · {item.published?"Опубликован":"Скрыт"}</small>
          <h3 className="font-semibold whitespace-pre-wrap">{item.prompt}</h3>
          <p className="text-sm">{item.flags.map(key=>filters[key]).join(" · ")} {item.related.map(id=>"#"+id).join(", ")}</p>
          <details><summary className="cursor-pointer">Ответы и объяснение</summary>
            {item.options.map((opt,i)=><p key={i}>{i===item.correct_index?"✓ ":""}{String.fromCharCode(65+i)}. {opt}</p>)}
            <p>{item.explanation}</p>
          </details>
          <button className="choice-pill" onClick={()=>{say("");setDraft(item)}}>Проверить и изменить</button>
        </li>)}</ul>
        <div className="flex flex-wrap gap-3 items-center">
          <button className="choice-pill" disabled={data.page<=1} onClick={()=>load({...query,page:data.page-1})}>Назад</button>
          <span>{data.page} / {Math.max(1,Math.ceil(data.counts[query.issue]/10))}</span>
          <button className="choice-pill" disabled={data.page*10>=data.counts[query.issue]} onClick={()=>load({...query,page:data.page+1})}>Далее</button>
        </div>
      </>}
    </>}
  </section>;
}
