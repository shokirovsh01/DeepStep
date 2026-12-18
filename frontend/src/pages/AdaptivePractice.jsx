import Lumi from "./Lumi";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Dropdown from "../components/Dropdown";
import PageIntro from "../components/PageIntro";
import {useStars} from "./useStars";
import { useAuth } from "../context/useAuth";
import { correctAnswer, formatNumber, numberInput } from "./workshopMath";

const names = ["Базовый", "Средний", "Сложный"];
const skills = [
  ["linear", "Алгебра · уравнения", (level, a, b, x) => {
    if (!level) return ["Найди x: x + " + b + " = " + (x + b), x, "Вычти " + b + " из обеих частей."];
    if (level === 1) return [`Найди x: ${a}x + ${b} = ${a*x+b}`, x, `Вычти ${b}, затем раздели ${a*x} на ${a}.`];
    const left = a + 1, right = a;
    return [`Найди x: ${left}x + ${b} = ${right}x + ${x+b}`, x, `Вычти ${right}x и ${b} из обеих частей. Останется x = ${x}.`];
  }],
  ["fraction", "Алгебра · дроби", (level, a, b, x) => {
    const d = a + b + x;
    if (!level) return [`Запиши дробью: ${a}/${d} + ${b}/${d}`, (a+b)/d, "Знаменатель общий. Сложи числители, знаменатель оставь."];
    if (level === 1) return [`Запиши дробью: 1/${a} + 1/${a*b}`, (b+1)/(a*b), `Общий знаменатель ${a*b}. Первая дробь равна ${b}/${a*b}.`];
    const denominator = a*b;
    return [`Запиши дробью: ${x}/${a} − 1/${b}`, (x*b-a)/denominator,
      `Можно взять общий знаменатель ${denominator}. Числитель будет ${x*b} − ${a} = ${x*b-a}.`];
  }],
  ["motion", "Физика · скорость движения", (level, a, b) => {
    if (!level) return [`Тело прошло ${a*b} м за ${b} с. Найди среднюю скорость в м/с.`, a, `Раздели путь на время: ${a*b} / ${b} = ${a} м/с.`];
    if (level === 1) return [`Скоростной поезд прошёл ${a*9} км за 15 мин. Найди среднюю скорость в км/ч.`, a*36, "15 мин — четверть часа. Умножь расстояние на четыре."];
    return [`За 20 мин велосипедист проехал ${a+1} км, а за 40 мин — ${b+2} км. Найди среднюю скорость в км/ч.`,
      a+b+3, `Путь равен ${a+1} + ${b+2} = ${a+b+3} км. Общее время 60 мин = 1 ч.`];
  }],
  ["circuit", "Физика · сила тока", (level, a, b) => {
    if (!level) return [`На омическом резисторе ${a} Ом напряжение ${a*b} В. Найди ток в А.`, b, `По закону Ома I = U/R = ${a*b}/${a}.`];
    if (level === 1) return [`Омические резисторы ${a} Ом и ${b} Ом соединены последовательно. Напряжение ${2*(a+b)} В. Найди общий ток в А.`,
      2, `Полное сопротивление R = ${a} + ${b} = ${a+b} Ом. Ток I = U/R.`];
    return [`Два омических резистора по ${2*a} Ом соединены параллельно. Напряжение ${a*b} В. Найди общий ток в А.`,
      b, `При параллельном соединении двух одинаковых резисторов R уменьшается вдвое. I = ${a*b}/${a}.`];
  }],
  ["mass-fraction", "Химия · массовая доля", (level, a, b) => {
    if (!level) return [`В ${100*b} г раствора содержится ${a*b} г соли. Найди долю соли в процентах.`, a, "Раздели массу соли на массу раствора и умножь на 100."];
    if (level === 1) return [`В ${100*b} г раствора ${2*a*b} г соли. После добавления ещё ${100*b} г воды найди массовую долю соли в процентах.`,
      a, "Вода увеличивает массу раствора вдвое. Масса соли сохраняется."];
    return [`Смешали равные массы двух растворов одной соли, с массовыми долями ${2*a}% и ${2*b}%. Найди долю соли в смеси в процентах.`,
      a+b, `При равных массах доля соли равна среднему: (${2*a} + ${2*b}) / 2 = ${a+b}%.`];
  }],
  ["amount", "Химия · количество вещества", (level, a, b) => {
    if (!level) return [`Молярная масса вещества 40 г/моль. Найди массу ${a} моль вещества в граммах.`, 40*a, "Умножь количество вещества на молярную массу."];
    if (level === 1) return [`Масса вещества ${40*a} г, молярная масса 40 г/моль. Найди количество в молях.`, a, "Раздели массу вещества на молярную массу."];
    const mass = a*b;
    return [`Молярная масса растворённого вещества 40 г/моль. В ${500*b} мл раствора его ${mass} г. Найди концентрацию в моль/л.`,
      a/20, `Количество n = ${mass}/40 моль. Объём ${500*b} мл = ${formatNumber(b/2)} л. Раздели n на объём в литрах.`];
  }],
];

const start = { level: 1, streak: 0, correct: 0, total: 0 };
const select = skills.map(([value, label]) => ({ value, label }));

function nextExercise(create, level, before = "") {
  for (let offset = 0; offset < 12; offset++) {
    const values = [0, 1, 2].map(() => 2 + Math.floor(Math.random() * 9));
    const item = create(level, ...values);
    if (item[0] !== before) return item;
  }
  return create(level, 13, 11, 7);
}

export default function AdaptivePractice() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const skill = skills.some(([id]) => id === params.get("skill")) ? params.get("skill") : skills[0][0];
  return <section className="mx-auto max-w-4xl space-y-4">
    <PageIntro title="Адаптивные задачи" description="Тренируй один навык. После ошибки задача проще, после двух верных ответов подряд — сложнее." />
    <Dropdown label="Навык" value={skill} options={select} onChange={(selected) => setParams({ skill: selected })} />
    <AdaptiveRound key={(user?.username || "guest") + ":" + skill} skill={skills.find(([id]) => id === skill)} username={user?.username} />
  </section>;
}

const coaching = {
  linear:"Подставь свой ответ вместо x. Получаются одинаковые числа по обе стороны знака равенства?",
  fraction:"Проверь общий знаменатель и знак действия. Знаменатели складывать не нужно.",
  motion:"Проверь единицы времени. Если скорость нужна в км/ч, вырази время в часах.",
  circuit:"Выпиши известные величины и вырази неизвестную из закона Ома.",
  amount:"Проверь, где масса, а где молярная масса. Какие единицы должны остаться?",
  "mass-fraction":"Проверь, какая масса относится ко всему раствору, а какая к веществу.",
};

function AdaptiveRound({ skill, username }) {
  useStars(username);
  const key = "deepstep-adaptive:" + (username || "guest") + ":" + skill[0];
  const [progress, setProgress] = useState(() => {
    try {
      const item = JSON.parse(localStorage.getItem(key));
      if (item && [0, 1, 2].includes(item.level) && ["streak","correct","total"].every((field) => Number.isInteger(item[field]) && item[field] >= 0)) return item;
    } catch { /* Practice is usable without a history. */ }
    return start;
  });
  const [item, setItem] = useState(() => nextExercise(skill[2], progress.level));
  const [answer, setAnswer] = useState("");
  const [hint, setHint] = useState(false);
  const [displayLevel, setDisplayLevel] = useState(progress.level);
  const [result, setResult] = useState(null);

  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(progress));
      if(progress.total>=4&&progress.correct/progress.total>=.75)window.dispatchEvent(new Event("lesson-finished")); } catch { /* Progress stays in this session. */ }
  }, [progress, key]);

  function check(event) {
    event.preventDefault();
    if (result) return;
    if (numberInput(answer) === null) { setHint(true); return; }
    const correct = correctAnswer(answer, item[1]);
    const streak = correct ? progress.streak + 1 : 0;
    const level = correct ? Math.min(2, displayLevel + Number(streak >= 2)) : Math.max(0, displayLevel - 1);
    setProgress({ level, streak: level !== displayLevel ? 0 : streak, correct: progress.correct + Number(correct), total: progress.total + 1 });
    setResult({ correct, level });
  }

  return <article className="stats-card max-w-3xl space-y-3 rounded-xl p-4">
    <p>{names[displayLevel]} · решено {progress.correct} из {progress.total}</p>
    <h2 className="text-xl font-bold">{item[0]}</h2>
    <Lumi task={item[0]} context={skill[1]+" · верно "+progress.correct+" из "+progress.total+" · "+(result?(result.correct?"верно":"ошибка"):"новая задача")}
      mood={result?.correct?"win":result||hint?"think":"idle"}
      message={result?.correct?(result.level>displayLevel?"Два верных ответа подряд! Следующая задача сложнее.":progress.streak===1&&displayLevel<2?"Верно! Ещё один точный ответ — и поднимемся на уровень выше.":"Верно! У тебя уже "+progress.correct+" правильных решений.")
        :result?(result.level<displayLevel?"Сделаем шаг назад и закрепим основу. ":"")+coaching[skill[0]]
        :hint?"Запиши ответ числом или дробью, например 3/4."
        :progress.total?"Твоя точность по этому навыку — "+Math.round(100*progress.correct/progress.total)+"%. "+(progress.streak&&displayLevel<2?"Ещё один верный ответ повысит уровень.":"Сначала попробуй решить самостоятельно.")
        :"Я Луми. Начни с первой задачи, а я помогу разобраться в решении."}/>
    <form className="flex flex-wrap gap-2" onSubmit={check}>
      <input className="w-36 rounded-lg border border-slate-400 px-3 py-2" value={answer} maxLength={40} required
        readOnly={Boolean(result)} inputMode="text" aria-label="Ответ" onChange={(event) => setAnswer(event.target.value)} />
      {!result && <button className="gradient-btn rounded-lg px-4 py-2" type="submit">Проверить</button>}
    </form>
    {hint && !result && <p>Введи число или дробь, например 3/4.</p>}
    {result && <div className="space-y-2" role="status">
      <p><strong>{result.correct ? "Верно." : "Есть ошибка."}</strong> {item[2]}</p>
      <p>Следующий уровень · {names[result.level].toLowerCase()}</p>
      <button type="button" className="choice-pill" onClick={() => {
        setItem(nextExercise(skill[2], progress.level, item[0]));
        setDisplayLevel(progress.level); setResult(null); setAnswer(""); setHint(false);
      }}>Следующая задача</button>
    </div>}
  </article>;
}


