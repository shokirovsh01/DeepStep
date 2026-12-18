export const ports=[
 {id:"dawn",name:"Станция «Заря»",pos:[50,29],color:"#ffdc90",deep:"#a3693a",port:true},
 {id:"zen",name:"Станция «Зенит»",pos:[50,69],color:"#83f1f6",deep:"#307488",port:true}
];
export const secrets=[
 {id:"echo",name:"Эхо",pos:[50,10],color:"#b6ffcc",deep:"#117658",need:3},
 {id:"iris",name:"Ирис",pos:[50,88],color:"#ffcddd",deep:"#963365",need:9}
];
export const sites={
 study:["Архив знаний","Обсерватория","Храм формул"],
 languages:["Камень письмен","Башня перевода","Маяк голосов"],
 work:["Кристалл памяти","Архив проектов","Капсула времени"],
 assistant:["Нейронный узел","Ядро Луми","Антенна связи"],
 games:["Врата арены","Крепость шахмат","Гоночный порт"],
 community:["Площадь встреч","Совет кланов","Радиоузел"],
 echo:["Зеркальная гряда","Пещера эха","Осколок луны"],
 iris:["Сады света","Шпиль заката","Звёздный колодец"]
};
export const palettes=[["Лёд","#96e8ff","#3464b8"],["Магма","#ffb478","#b13e43"],["Оазис","#75ffcc","#137762"],["Аметист","#e6a7ff","#703ebc"]];
export const weather=["Штиль","Полярное сияние","Метеорный поток"];
export function climate(minute,index,light,sky){
 const hour=((minute+index*3)%24+24)%24;
 return {day:light==="auto"?hour>=6&&hour<18:light==="day",hour,sky:sky==="auto"?Math.floor((minute+index)/4)%3:Number(sky)};
}
export function personal(list){
 return list.map(({name,tone},i)=>({id:"local"+i,name,pos:[[22,34],[75,30],[53,73]][i],color:palettes[tone][1],deep:palettes[tone][2]}));
}
export function loadLog(key){
 try{
  const d=JSON.parse(localStorage.getItem(key));
  if(Array.isArray(d?.worlds)&&d.worlds.length<=3&&d.worlds.every(w=>typeof w?.name==="string"&&Number.isInteger(w.tone)&&palettes[w.tone])&&Array.isArray(d.found))return d;
 }catch{/* Private browsing may restrict storage. */}
 return {found:[],worlds:[],light:"auto",sky:"auto",still:false};
}
