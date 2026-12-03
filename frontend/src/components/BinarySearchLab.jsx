import { useState } from "react";

const numbers = [-8, -2, 0, 3, 5, 8, 13, 17, 21, 34, 46, 60, 77, 95, 120];

function searchTrace(target) {
  const steps = [];
  let left = 0;
  let right = numbers.length - 1;
  while (left <= right) {
    const mid = Math.floor((left + right) / 2);
    const value = numbers[mid];
    steps.push({ left, right, mid, value });
    if (value === target) break;
    if (value < target) left = mid + 1;
    else right = mid - 1;
  }
  return steps;
}

export default function BinarySearchLab() {
  const [target, setTarget] = useState("46");
  const [count, setCount] = useState(0);
  const value = Number(target);
  const valid = target.trim() !== "" && Number.isSafeInteger(value);
  const steps = valid ? searchTrace(value) : [];
  const step = count ? steps[count - 1] : null;
  const found = step?.value === value;
  const finished = count > 0 && count === steps.length;
  const active = finished ? null : steps[count];
  const comparison = finished
    ? found ? "Число найдено на позиции " + (step.mid + 1) + "." : "Диапазон пуст. Такого числа в списке нет."
    : step ? step.value < value
      ? step.value + " меньше цели. Оставляем только числа правее."
      : step.value + " больше цели. Оставляем только числа левее."
    : "В первом шаге сравним цель с числом в середине списка.";

  return <section className="stats-card max-w-3xl space-y-4 rounded-xl p-5">
    <h2 className="text-xl font-bold">Бинарный поиск</h2>
    <p>Выбери целое число. На каждом шаге сравним его с серединой отсортированного диапазона и исключим половину кандидатов.</p>
    <label className="flex flex-wrap items-center gap-2">
      <span className="font-semibold">Искомое число</span>
      <input className="w-24 rounded-lg border border-slate-400 bg-transparent px-2 py-1" type="number" step="1" value={target}
        onChange={(event) => { setTarget(event.target.value); setCount(0); }} />
    </label>
    <ol aria-label="Отсортированные числа" className="grid grid-cols-5 gap-2 sm:grid-cols-8">
      {numbers.map((number, index) => {
        const highlighted = index === step?.mid;
        const inRange = Boolean(active && index >= active.left && index <= active.right);
        const style = highlighted ? "border-indigo-400 bg-indigo-600 text-white" :
          inRange ? "border-slate-400 bg-slate-500/15" : "border-slate-400/40 opacity-55";
        return <li key={number} className={"rounded-lg border py-2 text-center font-semibold tabular-nums " + style}
          aria-label={number + (highlighted ? ", проверяемое число" : inRange ? ", в диапазоне" : ", исключено")}>
          {number}
        </li>;
      })}
    </ol>
    <p role="status">{valid ? comparison : "Введи целое число."}</p>
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className="choice-pill" disabled={!valid || finished} onClick={() => setCount(count + 1)}>Следующий шаг</button>
      <button type="button" className="choice-pill" disabled={!count} onClick={() => setCount(0)}>Начать заново</button>
      <span className="text-sm">Сравнений: {count}</span>
    </div>
    {finished && <p className="text-sm">При последовательном поиске слева направо понадобилось бы сравнений: {found ? step.mid + 1 : numbers.length}.</p>}
  </section>;
}
