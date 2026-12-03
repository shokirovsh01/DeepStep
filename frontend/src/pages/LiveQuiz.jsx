import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api/client";
import PageIntro from "../components/PageIntro";
import { useAuth } from "../context/useAuth";

export default function LiveQuiz() {
  const { user, loading } = useAuth();
  const { code } = useParams();
  const navigate = useNavigate();
  const [input, setInput] = useState("");
  return <section className="space-y-5">
    <PageIntro title="Живая викторина" />
    {loading ? <p role="status">Загрузка…</p> : !user ? <Link to="/login" className="choice-pill"
      state={{ next: code ? "/live-quiz/" + code : "/live-quiz" }}>Войти</Link> :
      code ? <Room key={user.username + code} code={code} /> : <>
        <p>Введи код, который дал ведущий. Ведущий запускает викторину из учебной группы.</p>
        <form className="flex max-w-lg flex-wrap gap-2" onSubmit={(event) => {
          event.preventDefault();
          navigate("/live-quiz/" + input.trim().toUpperCase());
        }}>
          <input className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2 dark:border-slate-700"
            aria-label="Код викторины" minLength={8} maxLength={8} pattern="[0-9a-fA-F]{8}" required value={input}
            onChange={(e) => setInput(e.target.value)} placeholder="Код викторины" />
          <button type="submit" className="gradient-btn rounded-lg px-3 py-2">Войти по коду</button>
        </form>
      </>}
  </section>;
}

const teamNames = { blue: "Синие", orange: "Оранжевые" };
const stage = (room) => !room ? -1 : room.phase === "done" ? Infinity : room.phase === "waiting" ? 0 :
  room.position * 2 + (room.phase === "question" ? 1 : 2);
const latestRoom = (current, next) => stage(current) > stage(next) ? current : next;

function Scoreboard({ room }) {
  const [first, second] = room.teams;
  const score = first.score === undefined ? null : first.score * second.possible - second.score * first.possible;
  return <section className="space-y-2">
    <h3 className="font-bold">Команды</h3>
    {room.my_team && <p>Твоя команда · {teamNames[room.my_team]}</p>}
    {!room.host && !room.my_team && <p>Составы закреплены при создании комнаты. Сейчас можно посмотреть игру.</p>}
    <dl className="grid grid-cols-2 gap-2">{room.teams.map((team) => <div key={team.id}
      className="rounded-lg border border-slate-400 p-3">
      <dt className="font-bold">{teamNames[team.id]}</dt>
      <dd>Участников · {team.members}</dd>
      {team.score !== undefined && <dd>{team.score} из {team.possible} · {Math.round(team.score / Math.max(team.possible, 1) * 100)}%</dd>}
    </div>)}</dl>
    {room.phase === "done" && score !== null && <p role="status" className="font-bold">
      {score === 0 ? "Ничья по точности" : "Победители по точности · " + teamNames[score > 0 ? first.id : second.id]}
    </p>}
    {room.phase === "done" && <details open={Boolean(room.hardest?.length)}>
      <summary className="cursor-pointer font-bold">Вопросы с частыми ошибками</summary>
      {room.hardest?.length ? <ol className="mt-2 grid gap-2">{room.hardest.map((item) => <li key={item.position}
        className="rounded-lg border border-slate-400 p-3">
        <strong className="whitespace-pre-line break-words">{item.prompt}</strong><p>Неверных ответов {item.wrong} из {item.total}</p><p>Ответ · {item.answer}</p><p>{item.explanation}</p>
      </li>)}</ol> : <p>Неверных ответов среди сданных нет.</p>}
    </details>}
  </section>;
}

function Room({ code }) {
  const url = "/practice/live/" + encodeURIComponent(code) + "/";
  const [room, setRoom] = useState(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    let timer;
    async function pull() {
      try {
        const data = await api(url);
        if (active) {
          setRoom((current) => latestRoom(current, data));
          setError(false);
          if (data.phase !== "done") timer = setTimeout(pull, 1600);
        }
      } catch (failure) {
        if (active) {
          setError(true);
          if (![401, 403, 404].includes(failure.status)) timer = setTimeout(pull, 2400);
        }
      }
    }
    pull();
    return () => { active = false; clearTimeout(timer); };
  }, [url]);

  async function action(choice) {
    setBusy(true); setError(false);
    const advance = choice === undefined;
    try {
      await api(url + (advance ? "advance/" : ""), { method: "POST",
        body: advance ? { phase: room.phase, position: room.position } : { choice, position: room.position } });
      const next = await api(url);
      setRoom((current) => latestRoom(current, next));
    } catch { setError(true); }
    finally { setBusy(false); }
  }

  const label = { waiting: "Начать", question: "Показать разбор раунда", review: "Следующий вопрос" };
  return <div className="stats-card max-w-3xl space-y-3 rounded-xl p-4">
    <p className="font-semibold">Код · <strong className="font-mono">{code}</strong></p>
    {error && <p role="alert">Викторина недоступна. Проверь код и участие в группе.</p>}
    {!room && !error && <p role="status">Загрузка…</p>}
    {room && <>
      <h2 className="text-xl font-bold">{room.title}</h2>
      {room.teams && <Scoreboard room={room} />}
      {room.phase === "waiting" && <p role="status">Ждём начала у ведущего.</p>}
      {room.phase === "done" && <p role="status">{room.host ? "Викторина завершена." : "Твой результат · " + room.score + " / " + room.total}</p>}
      {room.question && <>
        <p className="whitespace-pre-line break-words">{room.position + 1} / {room.total} · {room.question.prompt}</p>
        <div className="grid gap-2">
          {room.question.options.map((option, index) => {
            const count = room.votes?.find((row) => row.choice === index)?.count || 0;
            return <button type="button" key={index}
              className={"choice-pill text-left " + (room.correct_index === index ? "border-emerald-500" : "")}
              aria-pressed={room.phase === "question" && room.my_answer === index}
              disabled={busy || room.host || (room.teams && !room.my_team) || room.phase !== "question" || room.my_answer !== null}
              onClick={() => action(index)}>
              {option}{room.phase === "review" && <> · {count} голосов{room.correct_index === index && " · верно"}</>}
            </button>;
          })}
        </div>
        {room.explanation && <p>{room.explanation}</p>}
      </>}
      {room.host && room.phase !== "done" && <button type="button" disabled={busy}
        className="gradient-btn rounded-lg px-3 py-2" onClick={() => action()}>{label[room.phase]}</button>}
    </>}
  </div>;
}
