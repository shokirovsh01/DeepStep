import {useId} from "react";

const heads = {
 p:"M25 39 C12 27 21 12 32 12 C44 12 52 28 39 39Z",
 r:"M20 39 L14 29 V11 H23 V19 H28 V11 H36 V19 H41 V11 H50 V29 L44 39Z",
 b:"M24 39 Q9 26 32 8 L37 14 L29 27 L40 18 Q52 31 40 39Z",
 q:"M19 39 L11 14 L23 27 L22 10 L32 24 L42 10 L41 27 L53 14 L45 39Z",
 k:"M22 39 Q4 15 29 22 V15 H23 V9 H29 V3 H35 V9 H41 V15 H35 V22 Q60 15 42 39Z",
 n:"M16 49 Q36 37 32 27 L18 35 L10 29 L23 13 L21 5 L32 11 Q55 12 48 49Z"
};
export default function Sculpture({piece,style}){
 const id=useId().replaceAll(":","");
 const white=piece.color==="w";
 const gold=style==="imperial";
 const palette=white?(gold?["#bc7831","#fff5c2","#ffdf84","#92531a"]:["#aaaec0","#fff","#f6f3ec","#818da6"]):
 (gold?["#271332","#965178","#511b40","#180e29"]:["#101326","#657791","#293453","#060917"]);
 const ink=white?"#394059":"#060b1b";
 return <svg viewBox="0 0 64 68" aria-hidden="true" className="sculpture">
   <defs><linearGradient id={id}>{palette.map((c,i)=><stop key={c} offset={[0,.27,.54,1][i]} stopColor={c}/>)}</linearGradient></defs>
   <ellipse cx="33" cy="60" rx="25" ry="5" fill="#090b25" opacity=".3"/>
   <g stroke={ink} strokeWidth="1.6" strokeLinejoin="round" fill={"url(#"+id+")"}>
     {piece.type!=="n" && <path d="M17 52 Q25 46 24 36 H40 Q39 46 47 52Z"/>}
     <path d={heads[piece.type]}/>
     {piece.type==="n"?<><circle cx="27" cy="19" r="2" fill={ink}/><path d="M37 16 Q48 24 43 41" fill="none"/></>:<rect x="18" y="36" width="28" height="5" rx="2.5"/>}
     {piece.type==="q" && [11,22,42,53].map(x=><circle key={x} cx={x} cy={x===11||x===53?14:10} r="2.6"/>)}
     <rect x="14" y="48" width="36" height="6" rx="3"/>
     <path d="M12 53 Q32 51 52 53 L56 59 Q32 65 8 59Z"/>
   </g>
   <path d="M14 55 Q31 54 44 55" stroke="white" strokeOpacity=".62" fill="none"/>
 </svg>
}
