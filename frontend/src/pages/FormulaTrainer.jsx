import { useState } from "react";
import { Link } from "react-router-dom";
import Dropdown from "../components/Dropdown";
import { formulaBank } from "./formulaBank";
import { formatNumber, subjects } from "./workshopMath";

const options = [{ value: "", label: "Все предметы" }, ...Object.entries(subjects).map(([value, label]) => ({ value, label }))];

function shuffle(array) {
  const result = [...array];
  for (let index = result.length - 1; index >= 1; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}
function makeRound(entries) {
  return shuffle(entries).slice(0, 5).map((correct) => {
    const same = shuffle(formulaBank.filter((item) => item.subject === correct.subject && item.id !== correct.id));
    const different = shuffle(formulaBank.filter((item) => item.subject !== correct.subject));
    return { correct, choices: shuffle([correct, ...[...same, ...different].slice(0, 3)]) };
  });
}

export default function FormulaTrainer() {
  const [subject, setSubject] = useState("");
  const [round, setRound] = useState([]);
  const [answers, setAnswers] = useState([]);
  const [position, setPosition] = useState(0);

  function start(entries) {
    setRound(makeRound(entries));
    setAnswers([]);
    setPosition(0);
  }

  const question = round[position];
  const selected = answers[position];
  const finished = round.length > 0 && !question;
  const mistakes = finished ? round.filter((item, index) => answers[index] !== item.correct.id).map((item) => item.correct) : [];

  return <section className="stats-card max-w-3xl space-y-4 rounded-xl p-4">
    <div className="flex flex-wrap gap-2">
      <Dropdown label="Предмет" value={subject} options={options} onChange={setSubject} />
      <button type="button" className="gradient-btn rounded-lg px-4 py-2" onClick={() => start(formulaBank.filter((item) => !subject || item.subject === subject))}>
        {round.length ? "Начать новую тренировку" : "Начать тренировку"}
      </button>
    </div>
    {question && <>
      <div><p className="text-sm">Вопрос {position + 1} из {round.length}</p>
        <h2 className="text-xl font-bold">Выбери формулу · {question.correct.title}</h2>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {question.choices.map((item) => <button type="button" key={item.id}
          className="formula-choice choice-pill" disabled={Boolean(selected)}
          data-feedback={selected ? item.id === question.correct.id ? "correct" : selected === item.id ? "incorrect" : undefined : undefined}
          onClick={() => setAnswers((previous) => previous.length === position ? [...previous, item.id] : previous)}>
          {item.formula}
        </button>)}
      </div>
      {selected && <div className="space-y-2" role="status">
        <p><strong>{selected === question.correct.id ? "Верно." : "Есть ошибка."}</strong> {question.correct.condition}</p>
        <p className="text-sm">Пример: {question.correct.fields.map((field, index) => field + " — " + formatNumber(question.correct.example[index])).join(", ")}. Ответ {formatNumber(question.correct.calculate(question.correct.example))} {question.correct.unit || ""}.</p>
        <button type="button" className="gradient-btn rounded-lg px-4 py-2" onClick={() => setPosition(position + 1)}>
          {position + 1 === round.length ? "Показать результат" : "Следующий вопрос"}
        </button>
      </div>}
    </>}
    {finished && <div className="space-y-2" role="status">
      <h2 className="text-xl font-bold">Верных ответов {round.length - mistakes.length} из {round.length}</h2>
      {mistakes.length > 0 && <><p>Повтори: {mistakes.map((item) => item.title).join(", ")}.</p>
        <button type="button" className="choice-pill" onClick={() => start(mistakes)}>Повторить ошибки</button></>}
      <Link to="/formulas" className="block underline">Открыть справочник формул</Link>
    </div>}
  </section>;
}
