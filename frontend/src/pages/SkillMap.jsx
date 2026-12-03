import { useState } from "react";
import { Link } from "react-router-dom";
import PageIntro from "../components/PageIntro";
import { useAuth } from "../context/useAuth";
import topics from "./lessonBank";

const map = {
  algebra: [
    ["fractions", "fraction", []], ["linear", "linear", ["fractions"]],
    ["systems", null, ["linear"]], ["function", null, ["linear"]],
  ],
  physics: [["speed", "motion", []], ["newton", null, ["speed"]], ["ohm", "circuit", []]],
  chemistry: [["atoms", null, []], ["molar", "amount", ["atoms"]], ["percent", "mass-fraction", []]],
};

function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}

export default function SkillMap() {
  const { user, loading } = useAuth();
  const [subject, setSubject] = useState("algebra");
  const who = user?.username || "guest";
  const old = read("deepstep-lessons:" + who, []);
  const complete = new Set(Array.isArray(old) ? old : []);
  const skillProgress = Object.fromEntries(Object.values(map).flatMap((row) => row.flatMap(([, drill]) =>
    drill ? [[drill, read("deepstep-adaptive:" + who + ":" + drill, null)]] : [])));
  const mastered = new Set(complete);
  for (const rows of Object.values(map)) {
    for (const [id, drill] of rows) {
      const attempts = skillProgress[drill];
      if (attempts?.total >= 4 && attempts.correct / attempts.total >= 0.75) mastered.add(id);
    }
  }
  const current = map[subject].map(([id, drill, prereqs]) => ({
    id, drill, prereqs, lesson: topics[subject].lessons.find((item) => item.id === id),
    progress: skillProgress[drill], done: mastered.has(id), missing: prereqs.filter((required) => !mastered.has(required)),
  }));
  const next = current.find((item) => !item.done && !item.missing.length);

  return <section className="mx-auto max-w-5xl space-y-4">
    <PageIntro title="Карта навыков" description="Порядок тем по алгебре, физике и химии. Учитывает пройденные уроки и адаптивные задачи в этом браузере." />
    {loading && <p role="status">Загрузка…</p>}
    <div className="choice-pills">
      {Object.entries(topics).map(([id, entry]) => <button type="button" className="choice-pill" key={id}
        aria-pressed={subject === id} onClick={() => setSubject(id)}>{entry.name}</button>)}
    </div>
    <section className="stats-card space-y-2 rounded-xl p-4">
      <p>Освоено {current.filter((item) => item.done).length} из {current.length}</p>
      <progress className="w-full" aria-label="Освоение предмета" max={current.length} value={current.filter((item) => item.done).length} />
      <p>{next ? "Следующий шаг · " + next.lesson.title : "Все темы раздела пройдены."}</p>
    </section>
    <ul className="grid gap-3 md:grid-cols-2">{current.map((item) => <li key={item.id} className="stats-card space-y-2 rounded-xl p-4">
      <h2 className="text-lg font-bold">{item.lesson.title}</h2>
      <p>{item.done ? "Освоено" : item.missing.length ? "Перед этим лучше пройти: " + item.missing.map((id) =>
        topics[subject].lessons.find((row) => row.id === id).title).join(", ") : item.progress?.total ? "Стоит повторить" : "Можно начать"}</p>
      {Boolean(item.progress?.total) && <p className="text-sm">Верных решений {item.progress.correct} из {item.progress.total}</p>}
      <div className="choice-pills">
        <Link className="choice-pill" to={"/learning-paths?subject=" + subject + "&lesson=" + item.id}>Открыть тему</Link>
        {item.drill && <Link className="choice-pill" to={"/adaptive-practice?skill=" + item.drill}>Тренировать навык</Link>}
      </div>
    </li>)}</ul>
  </section>;
}
