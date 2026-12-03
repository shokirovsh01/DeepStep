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
  { id: "binary", title: "Бинарный поиск" },
];

export default function Laboratory() {
  const [current, setCurrent] = useState(labs[0]);
  return <section className="space-y-5">
    <PageIntro title="Интерактивная лаборатория" description="Меняй параметры и смотри, как они влияют на результат." />
    <div className="choice-pills">{labs.map((item) => (
      <button type="button" key={item.id} className="choice-pill" aria-pressed={item.id === current.id}
        onClick={() => setCurrent(item)}>{item.title}</button>
    ))}</div>
    {current.id === "binary" ? <BinarySearchLab /> : <Experiment key={current.id} experiment={current} />}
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
  const graph = useRef(null);
  useEffect(() => {
    const canvas = graph.current;
    const ctx = canvas.getContext("2d");
    const [w,h] = [canvas.width, canvas.height];
    const margin = 53;
    const [, low, high] = experiment.fields[experiment.variable];
    const evaluate = (x) => experiment.calculate(...values.map((value, index) => index === experiment.variable ? x : value));
    const bottoms = [evaluate(low), evaluate(high), 0];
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
    ctx.beginPath(); ctx.moveTo(px(low), py(evaluate(low))); ctx.lineTo(px(high), py(evaluate(high))); ctx.stroke();
    ctx.fillStyle = "#ffbd85";
    ctx.beginPath(); ctx.arc(px(values[experiment.variable]), py(result), 6, 0, Math.PI*2); ctx.fill();
  }, [experiment, values, result]);
  return <canvas ref={graph} width={680} height={375} role="img"
    aria-label={experiment.axis[1] + " в зависимости от параметра «" + experiment.axis[0] + "». Текущий результат " + result}
    className="w-full rounded-xl border border-slate-700 bg-slate-950" />;
}
