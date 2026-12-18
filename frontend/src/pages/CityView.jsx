import {useId, useState, useEffect, useRef} from "react";

const range = n => Array.from({length:n},(_,i)=>i);
const roofs = {
  ocean:"M-14 0A14 14 0 0 1 14 0Z",
  jade:"M-19 0Q-4 -5 0 -16Q4 -5 19 0ZM-14 -9L0 -24L14 -9Z",
  ember:"M-14 0V-6H-9V-12H-4V-18H4V-12H9V-6H14V0Z",
  aurora:"M-14 0L-7 -20L3 -31L14 0Z"
};

function Tower({x,y,h,skin,id,n}) {
  return <g transform={`translate(${x} ${y-h})`}>
    <path d={`M-14 0L5 3V${h+3}L-14 ${h}Z`} fill={`url(#${id}glass)`}/>
    <path d={`M5 3L14 0V${h}L5 ${h+3}Z`} fill="#080e24"/>
    <path d={roofs[skin]} fill={`url(#${id}roof)`}/>
    <path d="M-14 0L5 3L14 0" stroke="#fff4cf" fill="none"/>
    {range(Math.floor((h-3)/7)).map(j=><path key={j}
      d={`M-12 ${6+j*7}l4 .6m2 .3l8 1.2m5 0l5 -1.7`} strokeWidth="1.7"
      className={(j+n)%5===0?"city-light":undefined}
      style={{animationDelay:-(j+n)*.73+"s"}}
      stroke={["#ffdc99","currentColor","#162943","#cffaff","#324567"][(n*3+j*7)%5]}/>)}
  </g>
}

export default function CityView({phase,skin,built}) {
  const id=useId().replace(/:/g,"");
  const paint=name=>"url(#"+id+name+")";
  const view=useRef(null);
  const [paused,pause]=useState(false);
  useEffect(()=>{
    if(!window.IntersectionObserver)return;
    const observer=new IntersectionObserver(([entry])=>{
      view.current?.classList.toggle("offscreen",!entry.isIntersecting);
    });
    observer.observe(view.current);
    return ()=>observer.disconnect();
  },[]);
  return <figure ref={view} className="city-view" data-paused={paused}>
    <svg viewBox="0 0 420 220" aria-hidden="true">
      <defs>
        <linearGradient id={id+"sky"} x2="0" y2="1">
          <stop stopColor="#040921"/><stop offset=".36" stopColor="#26335e"/>
          <stop offset=".68" stopColor="currentColor"/><stop offset="1" stopColor="#ffcd9c"/>
        </linearGradient>
        <linearGradient id={id+"glass"} x2=".25" y2="1">
          <stop stopColor="currentColor"/><stop offset=".22" stopColor="#273658"/><stop offset="1" stopColor="#090f28"/>
        </linearGradient>
        <linearGradient id={id+"roof"}>
          <stop stopColor="#fff2cc"/><stop offset=".32" stopColor="currentColor"/><stop offset=".9" stopColor="#192043"/>
        </linearGradient>
        <radialGradient id={id+"moon"} cx=".25" cy=".18" r=".85">
          <stop stopColor="#fff6df"/><stop offset=".52" stopColor="currentColor"/><stop offset="1" stopColor="#242048"/>
        </radialGradient>
      </defs>
      <rect width="420" height="180" fill={paint("sky")}/>
      {range(76).map(i=><circle key={i} cx={i*131%420} cy={i*i*17%103} r={i%7?.48:1} fill="#fff" opacity=".75"/>)}
      <g transform="translate(307 77) rotate(-23)">
        <circle r="57" fill="currentColor" opacity=".13"/>
        <ellipse rx="94" ry="13" fill="none" stroke="#ffe5cd" strokeWidth="4" opacity=".52"/>
        <circle r="48" fill={paint("moon")}/>
        <path d="M-94 0A94 13 0 0 0 94 0" stroke="#ffe3ba" strokeWidth="3" fill="none"/>
        <ellipse rx="99" ry="16" stroke="#fff" strokeWidth=".5" fill="none"/>
      </g>
      <path d="M0 116L54 77 97 116 136 93 210 140 328 96 355 108 420 61V180H0Z" fill="#25264f" opacity=".48"/>
      <path d="M0 90L72 134 116 113 185 160 354 119 420 86V180H0Z" fill="#191d40" opacity=".7"/>
      <g className="city-shuttle" transform="translate(70 46)">
        <path d="M-60 1H0" stroke="currentColor" opacity=".5"/>
        <path d="M-8 -4L14 0L-6 3L-2 0Z" fill="white"/>
      </g>
      <g id={id+"shore"}>
        {range(5+phase*4).map(i=><rect key={i} x={i*77%415} y={145-(i*13%31)-6*phase}
          width={8+i%5*3} height={16+(i*13%31)+6*phase} fill="#121f40" opacity=".7"/>)}
        {range(3+phase*2).map(i=><Tower key={i} id={id} skin={skin} n={i}
          x={210+(i-phase-1)*35} y={159} h={32+i*19%27+phase*(6+i*7%11)}/>)}
        {phase===4&&<g stroke="currentColor" fill="#121732">
          <path d="M198 161L209 0H211L222 161Z M176 31H244L227 39H193Z"/>
          <rect className="city-lift" x="204" y="56" width="12" height="9" rx="3" fill="#ffdead"/>
        </g>}
        <path fill="#070f23" d="M0 151L78 158 150 152 240 158 420 148V181H0Z"/>
        {built.includes("array")&&<path d="M13 156L22 131H68L59 156ZM38 131L29 156M53 131L44 156M18 143H64" stroke="currentColor" fill="#274378"/>}
        {built.includes("port")&&<path d="M362 151L371 135Q368 109 381 94Q394 109 391 135L401 151Z" fill={paint("roof")}/>}
        {built.includes("dome")&&<path d="M89 158A27 27 0 0 1 143 158ZM116 132L133 110L140 116L125 135Z" fill={paint("moon")}/>}
        <path d="M0 169H420" stroke="currentColor" strokeWidth="2"/>
        <path d="M0 174H420" stroke="#4c5d80" strokeWidth="3" strokeDasharray="32 9"/>
        <g className="city-train">
          <path d="M0 167L8 160H68L79 167Z" fill="#f8ebc9"/>
          <path d="M9 163H68" stroke="#145290" strokeWidth="3" strokeDasharray="7 2"/>
        </g>
      </g>
      <rect y="180" width="420" height="40" fill="#07152c"/>
      <use href={"#"+id+"shore"} transform="translate(0 278) scale(1 -.54)" opacity=".32"/>
      <path className="city-light" d="M10 187H95M59 193H130M199 186H330M261 197H354M211 207H306M86 205H182" stroke="currentColor" strokeDasharray="16 5 3 8"/>
    </svg>
    <button type="button" aria-label={paused?"Продолжить анимацию города":"Остановить анимацию города"} onClick={()=>pause(!paused)}>{paused?"▶":"Ⅱ"}</button>
  </figure>;
}

