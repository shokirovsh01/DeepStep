import {Observer,Rotation_EQJ_HOR,Horizon,Equator,SearchMoonQuarter,NextMoonQuarter,Seasons,SearchLunarEclipse,SearchGlobalSolarEclipse,SearchRiseSet,SearchLunarApsis,NextLunarApsis} from "astronomy-engine";

const rad=Math.PI/180;
export const objects={Sun:"Солнце",Moon:"Луна",Mercury:"Меркурий",Venus:"Венера",Mars:"Марс",Jupiter:"Юпитер",Saturn:"Сатурн",Uranus:"Уран",Neptune:"Нептун"};

export function positions(date,lat,lon){
 const observer=new Observer(lat,lon,0);
 const m=Rotation_EQJ_HOR(date,observer).rot;
 function project(ra,dec){
  const x=Math.cos(ra*rad)*Math.cos(dec*rad),y=Math.sin(ra*rad)*Math.cos(dec*rad),z=Math.sin(dec*rad);
  const axis=i=>x*m[0][i]+y*m[1][i]+z*m[2][i];
  return {alt:Math.asin(Math.min(1,Math.max(-1,axis(2))))/rad,az:(360+Math.atan2(-axis(1),axis(0))/rad)%360};
 }
 const planets=Object.entries(objects).map(([id,name])=>{
  const eq=Equator(id,date,observer,true,true);
  const h=Horizon(date,observer,eq.ra,eq.dec);
  return {id,name,alt:h.altitude,az:h.azimuth};
 });
 return {project,planets};
}

export function events(year,month){
 const from=new Date(Date.UTC(year,month,1)),until=new Date(Date.UTC(year,month+1,1));
 const result=[];
 const add=(time,name)=>{if(time.date>=from&&time.date<until)result.push({date:time.date,name})};
 for(let q=SearchMoonQuarter(from);q.time.date<until;q=NextMoonQuarter(q)){
  add(q.time,["Новолуние","Первая четверть","Полнолуние","Последняя четверть"][q.quarter]);
 }
 for(let a=SearchLunarApsis(from);a.time.date<until;a=NextLunarApsis(a)){
  add(a.time,(a.kind===0?"Перигей":"Апогей")+" Луны · "+Math.round(a.dist_km).toLocaleString("ru-RU")+" км");
 }
 const s=Seasons(year);
 add(s.mar_equinox,"Мартовское равноденствие");add(s.jun_solstice,"Июньское солнцестояние");
 add(s.sep_equinox,"Сентябрьское равноденствие");add(s.dec_solstice,"Декабрьское солнцестояние");
 const eclipseNames={total:"Полное",annular:"Кольцеобразное",partial:"Частное",penumbral:"Полутеневое"};
 for(const [search,label] of [[SearchLunarEclipse,"лунное"],[SearchGlobalSolarEclipse,"солнечное"]]){
  let t=from;
  while(t<until){
   const e=search(t);
   add(e.peak,eclipseNames[e.kind]+" "+label+" затмение · максимум");
   t=new Date(+e.peak.date+86400000);
  }
 }
 return result.sort((a,b)=>a.date-b.date);
}

export function crossings(date,lat,lon,id){
 const observer=new Observer(lat,lon,0);
 return [1,-1].map(dir=>SearchRiseSet(id,observer,dir,date,1)?.date);
}
