import {map,read} from "./skillData";
import {useStars} from "./useStars";
import Lumi from "./Lumi";
import { useState } from "react";
import { Link } from "react-router-dom";
import PageIntro from "../components/PageIntro";
import { useAuth } from "../context/useAuth";
import topics from "./lessonBank";
import "./constellations.css";

const stars = {
  fractions:[17,62,"Дроби"], linear:[45,30,"Уравнения"],
  systems:[80,20,"Системы"], function:[75,68,"Функция"],
  speed:[20,26,"Скорость"], newton:[48,65,"Ньютон"], ohm:[80,31,"Закон Ома"],
  atoms:[19,59,"Атомы"], molar:[50,23,"Моль"], percent:[80,57,"Доля"],
};
const accents = {algebra:"#92dfff", physics:"#ffd18b", chemistry:"#98f4c7"};

function Constellation({subject,items,next}){
  const [selected,select]=useState(null);
  const focus=items.find(item=>item.id===selected) || next || items[0];
  const count=items.filter(item=>item.done).length;
  const status=item=>item.done?"Освоено":item.missing.length?"Есть подготовительные темы":
    item.progress?.total?"Стоит повторить":"Можно начать";
  const advice = focus.missing.length ? "Перед темой «"+focus.lesson.title+"» советую пройти «"+items.find(item=>item.id===focus.missing[0]).lesson.title+"»."
    : focus.done ? (next?"Звезда уже горит! Дальше попробуй «"+next.lesson.title+"».":"Созвездие собрано! Выбери ещё один предмет.")
    : focus.progress?.total ? "У тебя "+focus.progress.correct+" верных ответов из "+focus.progress.total+". Давай закрепим тему «"+focus.lesson.title+"»."
    : "Начнём с темы «"+focus.lesson.title+"». Выбери звезду или открой урок.";
  return <>
    <Lumi mood={focus.done?"win":focus.missing.length?"think":"idle"} message={advice}/>
    <section className="skill-sky" aria-label={"Созвездие · "+topics[subject].name} style={{"--beam":accents[subject]}}>
    <div className="skill-atlas">
      <header><strong>{topics[subject].name}</strong><span>Освоено {count} из {items.length}</span></header>
      <div className="skill-stars">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {items.flatMap(item=>item.prereqs.map(from=>
            <line key={from+item.id} x1={stars[from][0]} y1={stars[from][1]} x2={stars[item.id][0]} y2={stars[item.id][1]}
              data-ready={!item.missing.includes(from)} vectorEffect="non-scaling-stroke"/>))}
        </svg>
        {items.map(item=>{
          const [x,y,label]=stars[item.id];
          return <button key={item.id} type="button" style={{left:x+"%",top:y+"%"}} data-done={item.done}
            aria-pressed={focus.id===item.id} aria-label={item.lesson.title+" · "+status(item)}
            onClick={()=>select(item.id)}>
            <span aria-hidden="true">{item.done?"✦":"✧"}</span>
            <b>{item.done?"✓ ":""}{label}</b>
          </button>;
        })}
      </div>
      <footer>{next?"Следующая тема · "+stars[next.id][2]:"Все звёзды зажжены!"}</footer>
    </div>
    <div className="skill-detail" aria-live="polite">
      <small>{status(focus)} · {focus.lesson.level} класс</small>
      <h2>{focus.lesson.title}</h2>
      {focus.missing.length>0 && <p>Сначала рекомендуем {focus.missing.map(id=>
        <button type="button" key={id} onClick={()=>select(id)}>{stars[id][2]}</button>)}</p>}
      {focus.progress?.total>0 && <p>Верно {focus.progress.correct} из {focus.progress.total}</p>}
      {!focus.done && <p>Пройди урок{focus.drill?" или реши минимум четыре задачи с точностью от 75%":""}, чтобы зажечь звезду.</p>}
      <Link to={"/learning-paths?subject="+subject+"&lesson="+focus.id}>Открыть урок →</Link>
      {focus.drill && <Link to={"/adaptive-practice?skill="+focus.drill}>Тренировать навык</Link>}
    </div>
  </section></>;
}

export default function SkillMap() {
  const { user, loading } = useAuth();
  const [subject, setSubject] = useState("algebra");
  const who = user?.username || "guest";
  const {key,status}=useStars(user?.username);
  const old = read(key, []);
  const complete = new Set(Array.isArray(old) ? old : []);
  const skillProgress = Object.fromEntries(Object.values(map).flatMap((row) => row.flatMap(([, drill]) =>
    drill ? [[drill, read("deepstep-adaptive:" + who + ":" + drill, null)]] : [])));
  const mastered = new Set(complete);
  for (const rows of Object.values(map)) {
    for (const [id, drill] of rows) {
      const attempts = skillProgress[drill];
      if (attempts?.total >= 4 && attempts.correct / attempts.total >= 0.75) mastered.add(id);
    }
  }
  const current = map[subject].map(([id, drill, prereqs]) => ({
    id, drill, prereqs, lesson: topics[subject].lessons.find((item) => item.id === id),
    progress: skillProgress[drill], done: mastered.has(id), missing: prereqs.filter((required) => !mastered.has(required)),
  }));
  const next = current.find((item) => !item.done && !item.missing.length);

  return <section className="mx-auto max-w-5xl space-y-4">
    <PageIntro title="Созвездия навыков" description="Выбери звезду, чтобы открыть тему. Линии показывают порядок изучения." />
    <small role="status">{status}</small>
    {loading && <p role="status">Загрузка…</p>}
    <div className="choice-pills">
      {Object.entries(topics).map(([id, entry]) => <button type="button" className="choice-pill" key={id}
        aria-pressed={subject === id} onClick={() => setSubject(id)}>{entry.name}</button>)}
    </div>
    {!loading && <Constellation key={subject} subject={subject} items={current} next={next}/>}
    <details><summary className="cursor-pointer py-3">Все темы списком</summary>
    <ul className="grid gap-3 md:grid-cols-2">{current.map((item) => <li key={item.id} className="stats-card space-y-2 rounded-xl p-4">
      <h2 className="text-lg font-bold">{item.lesson.title}</h2>
      <p>{item.done ? "Освоено" : item.missing.length ? "Перед этим лучше пройти: " + item.missing.map((id) =>
        topics[subject].lessons.find((row) => row.id === id).title).join(", ") : item.progress?.total ? "Стоит повторить" : "Можно начать"}</p>
      {Boolean(item.progress?.total) && <p className="text-sm">Верных решений {item.progress.correct} из {item.progress.total}</p>}
      <div className="choice-pills">
        <Link className="choice-pill" to={"/learning-paths?subject=" + subject + "&lesson=" + item.id}>Открыть тему</Link>
        {item.drill && <Link className="choice-pill" to={"/adaptive-practice?skill=" + item.drill}>Тренировать навык</Link>}
      </div>
    </li>)}</ul></details>
  </section>;
}


