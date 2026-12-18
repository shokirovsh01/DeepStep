import {useState} from "react";
import "./ice.css";

const topics=[
  ["Космос",["Какую планету называют Красной?", "Марс","Венера","Юпитер"],["Какая планета быстрее всех обходит Солнце?","Меркурий","Земля","Нептун"],["Что измеряют в парсеках?","Расстояние","Массу","Время"]],
  ["Код",["Какой тип имеет True в Python?","bool","int","str"],["Что вернёт 17 % 5 в Python?","2","3","5"],["Что выведет print(len(set('orbitbot')))?","5","6","8"]],
  ["Математика",["Чему равны 20% от 150?","30","20","15"],["Сколько градусов в сумме углов пятиугольника на плоскости?","540","360","720"],["Сколько способов расставить четыре разные книги в ряд?","24","16","12"]],
  ["Языки",["Как перевести moon?","Луна","Облако","Солнце"],["Выбери прошедшую форму глагола fly.","flew","flown","flyed"],["Какая форма подходит в If I had known, I … have helped?","would","will","am"]]
];
export default function KnowledgeBattle(){
  const [used,mark]=useState([]);
  const [score,points]=useState([0,0]);
  const [round,ask]=useState(null);
  const player=used.length%2,done=used.length===12;
  function choose(topic,n){
    const [question,...options]=topic[n];
    const correct=options[0];
    for(let k=2;k>0;k--){
      const j=Math.floor(Math.random()*(k+1));
      [options[j],options[k]]=[options[k],options[j]];
    }
    ask({question,options,correct,cost:n*100});
  }
  function answer(value){
    if(round.answer)return;
    if(value===round.correct)points(score.map((v,i)=>i===player?v+round.cost:v));
    ask({...round,answer:value});
  }
  return <div className="battle">
    <strong>Игрок 1 · {score[0]}　 /　 Игрок 2 · {score[1]}</strong>
    {done?<><h2>{score[0]===score[1]?"Ничья":"Победил игрок "+(score[0]>score[1]?1:2)}</h2>
      <button onClick={()=>{mark([]);points([0,0])}}>Ещё партия</button></>:<>
      <p>Ход игрока {player+1}. {round?"Вопрос за "+round.cost+" очков.":"Выберите тему и цену вопроса. Играйте по очереди на одном устройстве."}</p>
      {round?<><h2>{round.question}</h2>
        {round.options.map(v=><button key={v} disabled={!!round.answer} onClick={()=>answer(v)}>{v}</button>)}
        {round.answer&&<><strong role="status">{round.answer===round.correct?"Верно! +"+round.cost:"Верный ответ — "+round.correct}</strong>
          <button onClick={()=>{mark([...used,round.question]);ask(null)}}>{used.length===11?"Итоги":"Передать ход"}</button></>}
      </>:topics.map(topic=><div key={topic[0]}><strong>{topic[0]}</strong>
        {[1,2,3].map(n=><button disabled={used.includes(topic[n][0])} key={n} onClick={()=>choose(topic,n)}>{used.includes(topic[n][0])?"✓":n*100}</button>)}
      </div>)}
    </>}
  </div>;
}
