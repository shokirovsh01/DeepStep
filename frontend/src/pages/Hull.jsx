import {useId} from "react";

const wings={
  mirage:"M73 30 37 2 8 6 39 18 13 15 25 30 13 45 39 42 8 54 37 58Z",
  atlas:"M68 30 48 7 13 3 6 12 29 23 29 37 6 48 13 57 48 53Z",
  comet:"M68 30 44 10 4 3 24 21 11 30 24 39 4 57 44 50Z",
  zenith:"M73 30 52 9 21 2 6 14 36 12 20 30 36 48 6 46 21 58 52 51Z",
  scout:"M59 30L14 2 22 30 14 58Z",
  swift:"M61 30L6 4 24 24 12 30 24 36 6 56Z",
  falcon:"M64 30L37 5 11 2 28 20 13 17 9 43 28 40 11 58 37 55Z",
  eclipse:"M71 30Q36 -20 10 16L34 10 20 30 34 50 10 44Q36 80 71 30"
};
const paint={mirage:"#ce94ff",atlas:"#56ead9",comet:"#5dfff2",zenith:"#ffcb6d",scout:"#868bff",swift:"#36efd6",falcon:"#ff9843",eclipse:"#e487ff"};
export function Hull({model="scout"}){
 const id=useId().replaceAll(":","");
 return <>
   <defs><linearGradient id={id} x2="0" y2="1">
     <stop stopColor="#fff"/><stop offset=".35" stopColor={paint[model]}/>
     <stop offset=".6" stopColor="#354978"/><stop offset="1" stopColor={paint[model]}/>
   </linearGradient></defs>
   <path fill="var(--paint,#84efff)" d="M26 22L0 30 26 38Z"/>
   <path fill={"url(#"+id+")"} stroke={paint[model]} strokeWidth="1.3" d={wings[model]}/>
   {model==="falcon"&&<path fill="#fff3ba" d="M10 9H43V15H10ZM10 45H43V51H10Z"/>}
   <path fill="#edf7ff" d={model==="swift"?"M15 21L80 30 15 39 23 30Z":"M19 21Q53 12 78 30Q53 48 19 39Z"}/>
   <path fill="#8d9fbf" d="M19 30H78Q53 48 19 39Z"/>
   {model==="comet"&&<path stroke="#acfff4" strokeWidth="3" d="M10 8 40 17M10 52 40 43"/>}
   {model==="zenith"&&<path fill="#ffe19d" d="M20 14 64 30 20 46 32 30Z"/>}
   {model==="atlas"&&<path fill="#89ffea" stroke="#226a79" d="M5 7H39L47 14H5ZM5 53H39L47 46H5Z"/>}
   {model==="mirage"&&<path fill="#edcfff" d="M20 16 68 30 20 44 31 30Z"/>}
   <ellipse fill="#162348" stroke="var(--paint,#99edff)" cx="47" cy="30" rx="11" ry="6"/>
   <path fill="#9befff" d="M40 29Q44 23 54 29Z"/>
 </>;
}
