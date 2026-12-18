import "./MeteorField.css";

const paths=[
 [78,7,0,12],[33,20,3,11],[96,39,6,15],[52,6,8,16],[26,59,2,17],[89,47,9,13],[59,11,.32,12],[85,6,.62,12]
];
const rocks=[[9,33,54,43],[87,72,75,57],[23,80,26,29],[92,19,23,39],[14,38,14,34],[82,79,18,37],[73,13,12,26]];
export default function MeteorField(){
 return <div className="meteor-field" aria-hidden="true">
 {paths.map(([x,y,delay,duration],i)=><i key={i} style={{left:x+"%",top:y+"%",animationDelay:(delay-1)+"s",animationDuration:duration+"s"}}/>)}
 {rocks.map(([x,y,size,time],i)=><b key={i} style={{left:x+"%",top:y+"%",width:"min("+size+"px,"+size/7+"vw)",animationDuration:time+"s",animationDelay:-i*7+"s"}}>
 <svg viewBox="0 0 100 100" style={{animationDuration:(time+11)+"s"}}>
 <path fill="#18192b" d="M5 39 19 15 57 4 82 16 98 52 77 83 50 96 16 79Z"/>
 <path fill="#655f79" d="m5 39 14-24 38-11 25 12-29 14-32 24Z"/>
 <path fill="#b7acc1" d="M19 15 57 4 39 16 5 39Z"/>
 <path fill="#38354e" d="M21 54 53 30 82 16 69 44 43 63 16 79Z"/>
 <path fill="#4c495f" d="M5 39 21 54 16 79Z"/>
 <path fill="#242339" d="M82 16 98 52 74 67 43 63 69 44Z"/>
 <path fill="#090b19" d="M16 79 43 63 74 67 98 52 77 83 50 96Z"/>
 <path fill="#141729" d="M26 32 35 22 49 23 45 34 33 40ZM54 52 64 45 73 51 66 58Z"/>
 </svg></b>)}
 </div>
}