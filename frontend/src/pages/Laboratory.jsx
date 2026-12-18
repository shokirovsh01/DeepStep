import { useEffect, useRef, useState } from "react";
import PageIntro from "../components/PageIntro";
import BinarySearchLab from "../components/BinarySearchLab";

const labs = [
  { id: "newton", title: "Второй закон Ньютона", fields: [["Масса, кг", 1, 10, 2], ["Равнодействующая, Н", 0, 20, 10]],
    formula: "a = F/m", axis: ["Сила, Н", "Ускорение, м/с²"], variable: 1, unit: "м/с²", calculate: (m, f) => f/m,
    caption: "Масса постоянна для каждого графика. В инерциальной системе ускорение направлено вдоль равнодействующей." },
  { id: "ohm", title: "Закон Ома", fields: [["Сопротивление, Ом", 1, 20, 4], ["Напряжение, В", 0, 24, 12]],
    formula: "I = U/R", axis: ["Напряжение, В", "Ток, А"], variable: 1, unit: "А", calculate: (r, u) => u/r,
    caption: "График для омического проводника при постоянной температуре. Сопротивление показывает, насколько сильно меняется ток при изменении напряжения." },
  { id: "graph", title: "График функции", fields: [["Наклон k", -5, 5, 2], ["Свободный член b", -7, 7, 1], ["Координата x", -5, 5, 2]],
    formula: "y = kx + b", axis: ["Координата x", "Координата y"], variable: 2, unit: "", calculate: (k, b, x) => k*x+b,
    caption: "Меняй k, чтобы изменить наклон, и b, чтобы сдвинуть прямую вверх или вниз." },
  {id:"fall",title:"Свободное падение",fields:[["Ускорение, м/с²",1,25,10],["Время, с",0,12,3]],
    formula:"s = gt² / 2",axis:["Время, с","Путь, м"],variable:1,unit:"м",calculate:(g,t)=>g*t*t/2,caption:"Начальная скорость равна нулю. Сопротивление воздуха не учитываем."},
  {id:"spring",title:"Пружина",fields:[["Жёсткость, Н/м",1,100,25],["Удлинение, см",0,30,10]],
    formula:"E = kx² / 2",axis:["Удлинение, см","Энергия, Дж"],variable:1,unit:"Дж",calculate:(k,x)=>k*(x/100)**2/2,caption:"Удвой удлинение и сравни запасённую энергию в пределах упругой деформации."},
  {id:"wave",title:"Волна",fields:[["Амплитуда",1,6,2],["Частота",1,4,1],["x",-10,10,0]],
    formula:"y = A sin(ωx)",axis:["x, рад","y"],variable:2,unit:"",calculate:(a,b,x)=>a*Math.sin(b*x),caption:"Сравни число периодов при разных частотах."},
  {id:"tree",title:"Обход дерева"},
  {id:"network",title:"Пути в графе"},
  {id:"sort",title:"Сортировка"},
  { id: "binary", title: "Бинарный поиск" },
];

function Walk({tree}){
  const [start,setStart]=useState(0);
  const [step,go]=useState(0);
  const nodes=[[155,23],[80,82],[230,82],[37,143],[118,143],[192,143],[273,143]];
  const edges=[[0,1],[0,2],[1,3],[1,4],[2,5],[2,6],...(tree?[]:[[4,5],[1,2],[3,4]])];
  const queue=[start],order=[],parent=new Map([[start,null]]);
  while(queue.length){
    const u=queue.shift();
    order.push(u);
    for(const [a,b] of edges){
      const v=a===u?b:b===u?a:null;
      if(v!==null&&!parent.has(v)){
        parent.set(v,u);
        if(tree)queue.unshift(v);
        else queue.push(v);
      }
    }
  }
  const path=[];
  for(let u=order[step];u!==null;u=parent.get(u))path.unshift(u);
  const label=i=>"ABCDEFG"[i];
  return <section className="stats-card rounded-xl p-4 space-y-3">
    <h2>{tree?"Поиск в глубину":"Поиск в ширину"}</h2>
    <p>{tree?"Идём по ветви до конца и возвращаемся к развилке.":"Сначала обходим ближайших соседей. В графе без весов так можно найти кратчайший путь."} Нажми на вершину, чтобы сменить старт.</p>
    <svg viewBox="0 0 310 170" className="w-full max-w-xl rounded-xl bg-slate-950">
      {edges.map(([a,b])=><line key={a+"-"+b} x1={nodes[a][0]} y1={nodes[a][1]} x2={nodes[b][0]} y2={nodes[b][1]}
        stroke={path.includes(a)&&path.includes(b)&&(parent.get(a)===b||parent.get(b)===a)?"#ffd393":"#53597b"} strokeWidth="3"/>)}
      {nodes.map(([x,y],i)=>{
        const select=()=>{setStart(i);go(0)};
        return <g key={i} role="button" tabIndex={0} aria-label={"Старт "+label(i)} onClick={select}
          onKeyDown={e=>{if(["Enter"," "].includes(e.key)){e.preventDefault();select()}}} style={{cursor:"pointer"}}>
          <circle cx={x} cy={y} r="20" fill={order[step]===i?"#ffd393":order.indexOf(i)<step?"#81deff":"#b6aeed"}/>
          <text x={x} y={y+5} fill="#151734" textAnchor="middle">{label(i)}</text>
        </g>
      })}
    </svg>
    <p aria-live="polite">Порядок обхода · {order.slice(0,step+1).map(label).join(" → ")}</p>
    <p>Путь · {path.map(label).join(" → ")}</p>
    <div className="choice-pills">{[-1,1].map(d=><button className="choice-pill" key={d} disabled={step+d<0||step+d>=order.length}
      onClick={()=>go(step+d)}>{d<0?"Назад":"Далее"}</button>)}</div>
  </section>;
}

function SortLab(){
  const [input,change]=useState("6 2 9 4 5 1");
  const [step,go]=useState(0);
  const values=input.trim().split(/[,\s]+/).map(Number);
  const valid=values.length>=2&&values.length<=12&&values.every(v=>Number.isInteger(v)&&v>=1&&v<=99);
  if(!valid)values.length=0;
  const frames=[];
  for(let end=values.length-1;end>0;end--){
    let swapped=false;
    for(let i=0;i<end;i++){
      const swap=values[i]>values[i+1];
      frames.push({bars:[...values],i,text:values[i]+(swap?" > ":" ≤ ")+values[i+1]+(swap?" · Меняем местами":" · Оставляем порядок")});
      if(swap){
        [values[i],values[i+1]]=[values[i+1],values[i]];
        swapped=true;
      }
    }
    if(!swapped)break;
  }
  frames.push({bars:values,i:-2,text:"Готово · ряд отсортирован"});
  const frame=frames[step]||frames[0];
  return <section className="stats-card space-y-4 rounded-xl p-4">
    <h2>Пузырьковая сортировка</h2>
    <label>От 2 до 12 чисел от 1 до 99
      <input className="block w-full rounded-xl p-3 bg-slate-950 text-white" value={input} maxLength={48}
        onChange={e=>{change(e.target.value);go(0)}}/>
    </label>
    {valid?<><div className="flex items-end gap-1 h-48">
      {frame.bars.map((v,j)=><b key={j} style={{flex:1,textAlign:"center",borderRadius:6,color:"#101630",background:j===frame.i||j===frame.i+1?"#ffcb81":"#96dcff",height:25+150*v/Math.max(...values),fontSize:13}}>{v}</b>)}
    </div>
    <p aria-live="polite">{step+1}/{frames.length} · {frame.text}</p>
    <div className="choice-pills">{[["Сначала",0],["Назад",step-1],["Далее",step+1]].map(([label,to])=>
      <button className="choice-pill" key={label} disabled={to<0||to>=frames.length} onClick={()=>go(to)}>{label}</button>)}</div></>:<p>Введи числа через пробел.</p>}
  </section>;
}

export default function Laboratory() {
  const [current, setCurrent] = useState(labs[0]);
  return <section className="space-y-5">
    <PageIntro title="Интерактивная лаборатория" description="Меняй параметры и смотри, как они влияют на результат." />
    <div className="choice-pills">{labs.map((item) => (
      <button type="button" key={item.id} className="choice-pill" aria-pressed={item.id === current.id}
        onClick={() => setCurrent(item)}>{item.title}</button>
    ))}</div>
    {["tree","network"].includes(current.id)?<Walk key={current.id} tree={current.id==="tree"}/>:current.id==="sort"?<SortLab/>:current.id === "binary" ? <BinarySearchLab /> : <Experiment key={current.id} experiment={current} />}
  </section>;
}

function Experiment({ experiment }) {
  const [values, setValues] = useState(() => experiment.fields.map((item) => item[3]));
  const result = experiment.calculate(...values);
  return <div className="grid gap-4 xl:grid-cols-[minmax(220px,1fr)_minmax(0,2fr)]">
    <section className="stats-card space-y-4 rounded-xl p-4">
      <h2 className="font-bold">{experiment.formula}</h2>
      {experiment.fields.map(([name, min, max], index) => <label key={name} className="grid gap-1">
        <span>{name} · {values[index]}</span>
        <input type="range" min={min} max={max} value={values[index]}
          onChange={(e) => setValues((old) => old.map((value, key) => key === index ? Number(e.target.value) : value))} />
      </label>)}
      <output className="text-2xl font-bold tabular-nums">{Number(result.toFixed(2))} {experiment.unit}</output>
      <p className="text-sm">{experiment.caption}</p>
    </section>
    <Graph experiment={experiment} values={values} result={result} />
  </div>;
}

function Graph({ experiment, values, result }) {
  const [zoom,scale]=useState(1);
  const graph = useRef(null);
  useEffect(() => {
    const canvas = graph.current;
    const ctx = canvas.getContext("2d");
    const [w,h] = [canvas.width, canvas.height];
    const margin = 53;
    const [, min, max] = experiment.fields[experiment.variable];
    const span=(max-min)/zoom;
    const low=Math.max(min,Math.min(max-span,values[experiment.variable]-span/2));
    const high=low+span;
    const evaluate = (x) => experiment.calculate(...values.map((value, index) => index === experiment.variable ? x : value));
    const samples=Array.from({length:321},(_,i)=>low+(high-low)*i/320);
    const bottoms = [...samples.map(evaluate),result,0];
    const ymin = Math.min(...bottoms);
    const ymax = Math.max(...bottoms, ymin + 1);
    const px = (x) => margin + (x-low)/(high-low)*(w-2*margin);
    const py = (y) => h - margin - (y-ymin)/(ymax-ymin)*(h-2*margin);
    ctx.clearRect(0,0,w,h);
    ctx.font = "14px Segoe UI";
    ctx.fillStyle = "#b3bed5";
    for (let i = 0; i <= 5; i++) {
      const x = low + (high-low)*i/5;
      const y = ymin + (ymax-ymin)*i/5;
      ctx.strokeStyle = "#3d4a62";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(px(x), margin); ctx.lineTo(px(x), h-margin); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(margin, py(y)); ctx.lineTo(w-margin, py(y)); ctx.stroke();
      ctx.fillText(Number(x.toFixed(1)), px(x)-8, h-margin+19);
      ctx.fillText(Number(y.toFixed(1)), 10, py(y)+4);
    }
    ctx.fillText(experiment.axis[1], margin, 23);
    ctx.fillText(experiment.axis[0], w-165, h-10);
    ctx.strokeStyle = "#8eaaff";
    ctx.lineWidth = 3;
    ctx.beginPath(); samples.forEach(x=>ctx.lineTo(px(x),py(evaluate(x)))); ctx.stroke();
    ctx.fillStyle = "#ffbd85";
    ctx.beginPath(); ctx.arc(px(values[experiment.variable]), py(result), 6, 0, Math.PI*2); ctx.fill();
  }, [experiment, values, result,zoom]);
  return <section><div className="choice-pills">{[1,2,4].map(z=><button key={z} className="choice-pill" aria-pressed={zoom===z} onClick={()=>scale(z)}>×{z}</button>)}</div><canvas ref={graph} width={680} height={375} role="img"
    aria-label={experiment.axis[1] + " в зависимости от параметра «" + experiment.axis[0] + "». Текущий результат " + result}
    className="w-full rounded-xl border border-slate-700 bg-slate-950" /></section>;
}
