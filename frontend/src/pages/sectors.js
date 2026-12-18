import {palettes} from "./flightWorlds";

export function sectorWorlds(address){
 let seed=2166136261;
 for(const c of address)seed=Math.imul(seed^c.charCodeAt(0),16777619);
 function roll(n){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   return Math.floor(seed/4294967296*n);
 }
 const starts=["Вел","Ар","Мир","Кал","Нер","Сол","Ор","Тал","Лир","Зен"];
 const ends=["ия","он","ея","ис","ара","ида","ос"];
 const count=3+roll(4);
 const names=new Set();
 return [[23,17],[73,16],[79,49],[73,79],[22,78],[20,47]].slice(0,count).map(([x,y],i)=>{
   const [,color,deep]=palettes[roll(palettes.length)];
   let name;
   do{name=starts[roll(starts.length)]+ends[roll(ends.length)]}while(names.has(name));
   names.add(name);
   const first=roll(8)+1,step=roll(7)+2;
   return {id:"sector:"+address+":"+i,name,color,deep,pos:[x+roll(9)-4,y+roll(7)-3],
     relic:{first,step,message:["Мы спрятали архив в ледяном океане.","За последней луной остался наш дом.","Звёздные врата построили дети Земли.","Когда погасло солнце, мы ушли под землю."][roll(4)]}};
 });
}
