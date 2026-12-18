import {useEffect,useState} from "react";
import queries from "./ormQueries.json";

const students=[
  ["Ника","Орион",95],["Амир","Вега",85],["Саша","Орион",70],
  ["Зара","Вега",95],["Али","Вега",55],["Лея","Орион",85]
];

export default function OrmLab(){
  const [lookup,filter]=useState("gte");
  const [score,setScore]=useState("85");
  const [order,sort]=useState("-score");
  const [result,setResult]=useState(null);
  const group=order==="team";
  const valid=score!==""&&Number.isInteger(+score)&&+score>=0&&+score<=100;
  const sql=queries[lookup+":"+order];
  const key=sql+score;
  const query="(Student.objects\n    .filter(score__"+lookup+"="+(valid?Number(score):"…")+")\n    "+
    (group?'.values("team")\n    .annotate(total=Count("id"))\n    .order_by("team"))':
      '.values("name", "team", "score")\n    .order_by("'+order+'", "id"))');

  useEffect(()=>{
    if(!valid)return;
    let cancelled=false;
    async function execute(){
      const [{default:init},{default:wasm}]=await Promise.all([import("sql.js"),import("sql.js/dist/sql-wasm.wasm?url")]);
      const SQL=await init({locateFile:()=>wasm});
      if(cancelled)return;
      const db=new SQL.Database();
      try{
        db.run("CREATE TABLE students(id INTEGER PRIMARY KEY,name TEXT,team TEXT,score INTEGER)");
        for(const row of students)db.run("INSERT INTO students(name,team,score) VALUES(?,?,?)",row);
        const rows=db.exec(sql,[Number(score)])[0]?.values||[];
        setResult({key,rows});
      }finally{db.close()}
    }
    execute().catch(()=>{if(!cancelled)setResult({key,error:true})});
    return ()=>{cancelled=true};
  },[valid,key,score,sql]);

  return <div className="orm-lab">
    <p>Меняй условия и смотри, как Django переводит запрос в SQL. Учебная таблица Student содержит шесть учеников.</p>
    <div className="lab-cells">
      <select aria-label="Условие для баллов" value={lookup} onChange={e=>filter(e.target.value)}>
        <option value="gte">Баллы ≥</option><option value="lte">Баллы ≤</option><option value="exact">Баллы =</option>
      </select>
      <input aria-label="Баллы" type="number" min="0" max="100" value={score} onChange={e=>setScore(e.target.value)}/>
      <select aria-label="Вывод" value={order} onChange={e=>sort(e.target.value)}>
        <option value="-score">Сначала лучшие</option><option value="score">По возрастанию баллов</option>
        <option value="name">По имени</option><option value="team">Число учеников по командам</option>
      </select>
    </div>
    <div className="orm-pair">
      <div><strong>Django ORM</strong><pre>{group?"from django.db.models import Count\n":""}{query}</pre></div>
      <div><strong>SQLite · параметр {valid?Number(score):"…"}</strong><pre>{sql.replace(/ (FROM|WHERE|GROUP BY|ORDER BY) /g,"\n$1 ")}</pre></div>
    </div>
    <p>{group?"Сначала WHERE отбирает учеников, затем GROUP BY объединяет их по командам. COUNT считает учеников в каждой группе.":"Знак ? обозначает параметр. SQLite получает значение баллов отдельно от текста запроса. При равенстве значений порядок определяет id."}</p>
    <div role="status">{!valid?"Введи целое число от 0 до 100.":result?.key!==key?"Запускаем SQLite…":result.error?"Не удалось загрузить SQLite. Открой вкладку повторно.":!result.rows.length?"Нет подходящих учеников.":<table>
      <caption>Результат · строк {result.rows.length}</caption>
      <thead><tr>{(group?["Команда","Учеников"]:["Имя","Команда","Баллы"]).map(h=><th key={h}>{h}</th>)}</tr></thead>
      <tbody>{result.rows.map((row,i)=><tr key={i}>{row.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody>
    </table>}</div>
  </div>;
}
