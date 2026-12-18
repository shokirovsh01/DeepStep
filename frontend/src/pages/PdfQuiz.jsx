import {useEffect,useRef,useState} from "react";
import {Link} from "react-router-dom";
import PageIntro from "../components/PageIntro";
import "./pdfQuiz.css";

function shuffle(items){
  const list=[...items];
  for(let i=list.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [list[i],list[j]]=[list[j],list[i]];
  }
  return list;
}
const stop=new Set("когда после перед может также через чтобы которое который которые является этого поэтому таким между можно только других about which their these there would where during".split(" "));
const terms=text=>[...text.matchAll(/\p{L}{5,}/gu)].filter(m=>!stop.has(m[0].toLowerCase()));

function questions(pages,count){
  const pool=new Set();
  const groups=pages.map(({number,text})=>{
    const lines=text.split(/(?<=[.!?;])\s+/u).filter(t=>t.length>=38&&t.length<=360);
    for(const line of lines)for(const [word] of terms(line))pool.add(word.toLowerCase());
    return shuffle(lines).map(line=>({number,line}));
  });
  const result=[],seen=new Set(),words=shuffle(pool);
  while(groups.some(g=>g.length)&&result.length<count){
    for(const group of groups){
      if(!group.length||result.length>=count)continue;
      const {number,line}=group.pop();
      const lower=line.toLowerCase();
      if(seen.has(lower))continue;
      for(const m of shuffle(terms(line))){
        const key=m[0].toLowerCase();
        if(seen.has(key)||lower.split(key).length!==2)continue;
        const other=[];
        for(const word of words){
          if(!lower.includes(word)&&Math.abs(word.length-key.length)<=5)other.push(word);
          if(other.length===3)break;
        }
        if(other.length<3)continue;
        result.push({number,line,key,options:shuffle([...other,key]),prompt:line.slice(0,m.index)+" ____ "+line.slice(m.index+m[0].length)});
        seen.add(key);seen.add(lower);
        break;
      }
    }
  }
  return result;
}

export default function PdfQuiz(){
  const job=useRef(null);
  const [doc,setDoc]=useState(null);
  const [from,setFrom]=useState(1),[to,setTo]=useState(1),[count,setCount]=useState(5);
  const [pages,setPages]=useState([]),[quiz,setQuiz]=useState([]);
  const [answers,setAnswers]=useState([]),[pick,setPick]=useState("");
  const [busy,setBusy]=useState(""),[error,setError]=useState("");
  useEffect(()=>()=>{job.current?.destroy();job.current=null},[]);
  function reset(){
    setPages([]);setQuiz([]);setAnswers([]);setPick("");setError("");
  }
  async function open(file){
    if(!file)return;
    reset();setDoc(null);
    job.current?.destroy();job.current=null;
    if(file.size>30*1024*1024||!file.name.toLowerCase().endsWith(".pdf")){
      setError("Выбери PDF размером до 30 МБ.");return;
    }
    setBusy("Открываю документ…");
    try{
      const [pdf,worker,data]=await Promise.all([import("pdfjs-dist"),import("pdfjs-dist/build/pdf.worker.min.mjs?worker&url"),file.arrayBuffer()]);
      pdf.GlobalWorkerOptions.workerSrc=worker.default;
      job.current=pdf.getDocument({data,isEvalSupported:false,enableXfa:false});
      const document=await job.current.promise;
      setDoc(document);setFrom(1);setTo(Math.min(5,document.numPages));
    }catch(e){
      setError(e.name==="PasswordException"?"PDF защищён паролем. Выбери открытую копию.":"Не удалось открыть PDF. Проверь файл и подключение для загрузки модуля чтения.");
    }finally{setBusy("")}
  }
  async function preview(){
    reset();
    const extracted=[];
    try{
      for(let n=Number(from);n<=Number(to);n++){
        setBusy("Читаю страницу "+n+" из "+to);
        const page=await doc.getPage(n);
        const content=await page.getTextContent();
        const text=content.items.map(i=>i.str||"").join(" ").replace(/(\p{L})-\s+(\p{Ll})/gu,"$1$2").replace(/\s+/g," ").trim();
        page.cleanup();
        if(text)extracted.push({number:n,text:text.slice(0,20000)});
      }
      if(!extracted.length)setError("Текст не найден. Для сканов используй фотографию страницы в тесте по конспекту.");
      setPages(extracted);
    }catch{setError("Не удалось прочитать страницы. Попробуй другой диапазон.")}
    finally{setBusy("")}
  }
  function start(list){
    setError(list.length?"":"Мало материала. Выбери больше страниц с полными предложениями.");
    setQuiz(list);setAnswers([]);setPick("");
  }
  const valid=Number.isInteger(+from)&&Number.isInteger(+to)&&+from>=1&&+to>=+from&&+to<=doc?.numPages&&+to-(+from)<20;
  const item=quiz[answers.length];
  const missed=quiz.filter((q,i)=>answers[i]&&answers[i]!==q.key);
  return <section className="pdf-lab">
    <PageIntro title="Тест из PDF" description="Выбери страницы учебника и восстанови пропущенные слова. Документ и ответы остаются в этой вкладке."/>
    {!quiz.length?<div className="pdf-box">
      <label>Учебник · PDF до 30 МБ<input type="file" accept=".pdf,application/pdf" disabled={!!busy} onChange={e=>open(e.target.files?.[0])}/></label>
      {doc&&<>
        <p>Страниц в документе — {doc.numPages}. Выбери до 20 за раз.</p>
        <div className="pdf-range">{[["С",from,setFrom],["По",to,setTo]].map(([title,value,set])=>
          <label key={title}>{title}<input type="number" min="1" max={doc.numPages} value={value} disabled={!!busy} onChange={e=>{reset();set(e.target.value)}}/></label>)}
          <label>Вопросы<select value={count} onChange={e=>setCount(+e.target.value)}>{[5,10,15].map(n=><option key={n}>{n}</option>)}</select></label>
        </div>
        {!valid&&<p role="alert">Проверь номера страниц и длину диапазона.</p>}
        {!pages.length&&<button disabled={!valid||!!busy} onClick={preview}>Прочитать страницы</button>}
      </>}
      {busy&&<p role="status">{busy}</p>}
      {!!pages.length&&<>
        <details><summary>Предпросмотр · страниц с текстом {pages.length}</summary>{pages.map(p=><p key={p.number}><b>Стр. {p.number}</b> · {p.text.slice(0,450)}</p>)}</details>
        <button onClick={()=>start(questions(pages,count))}>Составить тест</button>
      </>}
      {error&&<p role="alert">{error}</p>}
      <Link to="/notes-quiz">Тест по фото или конспекту →</Link>
    </div>:<div className="pdf-box">
      {item?<>
        <strong>Вопрос {answers.length+1} из {quiz.length} · Стр. {item.number}</strong>
        {quiz.length<count&&!answers.length&&<small>В этом раунде {quiz.length} вопросов. Для более длинного теста добавь страницы.</small>}
        <h2>Какое слово пропущено?</h2><p>{item.prompt}</p>
        {item.options.map(word=><button className="pdf-option" key={word} disabled={!!pick} data-mark={pick?(word===item.key?"yes":word===pick?"no":""):""} onClick={()=>setPick(word)}>{word}</button>)}
        {pick&&<><p role="status"><b>{pick===item.key?"Верно!":"Верный ответ — "+item.key+"."}</b> {item.line}</p>
          <button onClick={()=>{setAnswers([...answers,pick]);setPick("")}}>{answers.length+1===quiz.length?"Результат":"Дальше"}</button></>}
      </>:<>
        <h2>Верно {quiz.length-missed.length} из {quiz.length}</h2>
        {missed.map(q=><p key={q.key}><b>Стр. {q.number} · {q.key}</b> — {q.line}</p>)}
        {!!missed.length&&<button onClick={()=>start(missed)}>Повторить ошибки</button>}
        <button onClick={()=>start(questions(pages,count))}>Новый тест</button>
      </>}
      <button className="pdf-back" onClick={reset}>К выбору страниц</button>
    </div>}
  </section>;
}

