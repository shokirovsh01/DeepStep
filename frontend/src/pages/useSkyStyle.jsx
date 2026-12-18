import {useRef,useState} from "react";
import {useI18n} from "../context/useI18n";
import "./skyStyle.css";

const key="deepstep-sky-v1";
const options={sky:["classic","polar","sunset"],light:["auto","ice","gold"],warp:["full","disc","off"]};
const labels={
  ru:["Оформление галактики","Туманность","Орион","Полярное сияние","Закат","Сияние","По планете","Лёд","Золото","Переходы","Тоннель","Чёрная дыра","Без портала","Сбросить","Готово","Не удалось сохранить выбор."],
  en:["Galaxy style","Nebula","Orion","Aurora","Sunset","Glow","Planet","Ice","Gold","Transitions","Tunnel","Black hole","No portal","Reset","Done","Could not save settings."],
  tg:["Ороиши галактика","Туманнокӣ","Орион","Шафақи қутбӣ","Ғуруб","Дурахш","Сайёра","Ях","Тилло","Гузариш","Нақб","Сӯрохи сиёҳ","Бе портал","Барқарор","Тайёр","Сабт нашуд."]
};
function load(){
  let value;
  try{value=JSON.parse(localStorage.getItem(key))}catch{/* defaults */}
  return Object.fromEntries(Object.entries(options).map(([k,v])=>[k,v.includes(value?.[k])?value[k]:v[0]]));
}
export default function useSkyStyle(){
  const [style,set]=useState(load);
  const [failed,warn]=useState(false);
  const dialog=useRef(null);
  const {lang}=useI18n();
  const t=labels[lang]||labels.ru;
  function apply(next){
    set(next);
    try{localStorage.setItem(key,JSON.stringify(next));warn(false)}catch{warn(true)}
  }
  const attrs={"data-sky":style.sky,"data-light":style.light,"data-warp":style.warp};
  const control=<>
    <button className="galaxy-control tune-sky" type="button" title={t[0]} aria-label={t[0]} onClick={()=>dialog.current.showModal()}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3 7h4m5 0h9M3 17h9m5 0h4"/><circle cx="9.5" cy="7" r="2.5"/><circle cx="14.5" cy="17" r="2.5"/></svg>
    </button>
    <dialog className="sky-style" aria-label={t[0]} ref={dialog} onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
      <div>
        <h2>{t[0]}</h2>
        <div aria-hidden="true" className="sky-sample"><i/></div>
        {Object.entries(options).map(([k,v],i)=><fieldset key={k}><legend>{t[1+i*4]}</legend>
          {v.map((choice,j)=><button key={choice} type="button" aria-pressed={style[k]===choice} onClick={()=>apply({...style,[k]:choice})}>{t[2+i*4+j]}</button>)}
        </fieldset>)}
        {failed&&<p role="alert">{t[15]}</p>}
        <footer><button onClick={()=>apply({sky:"classic",light:"auto",warp:"full"})}>{t[13]}</button>
        <button onClick={()=>dialog.current.close()}>{t[14]}</button></footer>
      </div>
    </dialog>
  </>;
  return {attrs,control};
}
