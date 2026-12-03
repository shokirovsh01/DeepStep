import { lazy, Suspense, useEffect, useState } from "react";
import { MobileIcon } from "./components/MobileLayout";
import { answerQuestion, loadStudy, questions, saveStudy, startRound, subjects } from "./offlineStudy";
import "./offlineApp.css";

const Chess = lazy(() => import("./games/ChessGame"));
const Network = lazy(() => import("./games/NetworkGame"));
const Pulse = lazy(() => import("./games/PulseGame"));

const tabs = [
  ["home", "home", "Главная"], ["study", "study", "Учёба"], ["progress", "chart", "Прогресс"],
  ["notes", "work", "Заметки"], ["games", "bolt", "Игры"],
];

const symbols = { algebra: "x²", physics: "F", chemistry: "H₂O", english: "Aa", geography: "⌾", history: "◷", python: "Py", javascript: "JS", web: "</>" };

const exercises = [
  ["Алгебра", "Реши 3(x − 2) = 12.", "Раздели обе части на 3. Получится x − 2 = 4. Прибавь 2, получишь x = 6. Подстановка даёт 3(6 − 2) = 12."],
  ["Физика", "Велосипедист проехал 12 км за 30 минут. Найди среднюю путевую скорость.", "30 минут — это 0,5 часа. Раздели путь на время: 12 / 0,5 = 24 км/ч."],
  ["Химия", "Посчитай число атомов каждого элемента в 2H₂O и 3CO₂.", "В 2H₂O четыре атома H и два атома O. В 3CO₂ три атома C и шесть атомов O. Коэффициент умножает все индексы формулы."],
];

function currentPage() {
  const hash = location.hash.slice(1);
  return tabs.some(([id]) => id === hash) ? hash : "home";
}

export default function OfflineApp() {
  const [page, setPage] = useState(currentPage);
  const [study, setStudy] = useState(loadStudy);
  const [game, setGame] = useState(null);
  const [showRound, setShowRound] = useState(true);
  const [storageError, setStorageError] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", localStorage.getItem("theme") !== "light");
    const onHash = () => setPage(currentPage());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  useEffect(() => {
    try { saveStudy(study); }
    catch { queueMicrotask(() => setStorageError(true)); }
  }, [study]);
  useEffect(() => { window.scrollTo(0, 0); }, [page]);

  const attempts = Object.values(study.attempts);
  const xp = attempts.filter((item) => item.correct > 0).length;
  const missed = attempts.filter((item) => item.missed).length;
  const subjectStats = subjects.map((subject) => {
    const items = subject.questions.map(({ id }) => study.attempts[id]).filter(Boolean);
    return { subject, answered: items.length, correct: items.filter((item) => item.correct > 0).length,
      missed: items.filter((item) => item.missed).length };
  });
  const nextReview = subjectStats.find((item) => item.missed)?.subject;
  const round = study.round;
  const currentQuestion = questions[round?.ids[round.index]];
  const selection = round?.answers[round.index];
  const points = round?.answers.filter((option, index) => option === questions[round.ids[index]].correct).length || 0;
  const gameView = { chess: Chess, network: Network, pulse: Pulse }[game];

  function openRound(subject, review = false) {
    setStudy((previous) => startRound(previous, subject, review));
    setShowRound(true);
    location.hash = "study";
    window.scrollTo(0, 0);
  }

  function advance() {
    setStudy((previous) => ({ ...previous, round: { ...previous.round, index: previous.round.index + 1 } }));
    window.scrollTo(0, 0);
  }

  const displayRound = showRound && round;
  const hasOpenRound = round && round.index < round.ids.length;
  const Game = gameView;

  return <div className="app-shell offline-app">
    <header className="app-top"><div className="app-width app-top-inner">
      <a href="#home" className="app-brand"><img src="/favicon.svg?v=6" width="36" height="36" alt="" />DeepStep</a>
      <span className="offline-status">Офлайн <strong>{xp} XP</strong></span>
    </div></header>
    <main className="app-main app-width offline-main" id="main-content">
      {storageError && <p className="app-connection" role="alert">Не удалось сохранить данные на устройстве.</p>}
      {page === "home" && <div className="app-home">
        <div className="app-hero">
          <div><h1>С чего начнём?</h1><p>Решай задачи, разбирай ошибки и следи за прогрессом даже без интернета.</p></div>
          <div className="app-hero-actions">
            <a href="#study" className="app-primary" onClick={() => setShowRound(true)}>{hasOpenRound ? "Продолжить тренировку" : "Выбрать предмет"}</a>
            <span className="app-score">{subjects.length} предметов</span>
          </div>
        </div>
        {window.deepStepAndroid && <div className="offline-panel offline-stack">
          <h2>Полная версия</h2>
          {window.deepStepHasServer ? <div className="flex flex-wrap gap-2">
            <a className="app-primary" href="/mobile">Перейти онлайн</a>
            <a className="choice-pill" href="/__android/settings">Сервер</a>
          </div> : <>
            <p>Подключи сервер, чтобы войти в аккаунт сайта и открыть ИИ, рейтинг, группы и другие разделы.</p>
            <a className="app-primary w-fit" href="/__android/settings">Подключить сервер</a>
          </>}
        </div>}
        <h2>Быстрый доступ</h2>
        <div className="app-quick-grid">
          <button type="button" className="app-tile text-left" onClick={() => openRound(subjects[0])}>
            <span className="app-tile-icon" data-tone="mint"><MobileIcon name="bolt" /></span><strong>Короткий тест</strong><small>5 вопросов по алгебре</small>
          </button>
          <a href="#progress" className="app-tile">
            <span className="app-tile-icon" data-tone="lavender"><MobileIcon name="cards" /></span>
            <strong>Повторить ошибки</strong><small>{missed} к повторению</small>
          </a>
          <a href="#notes" className="app-tile">
            <span className="app-tile-icon" data-tone="peach"><MobileIcon name="work" /></span><strong>Мои заметки</strong><small>Черновик хранится на телефоне</small>
          </a>
          <a href="#games" className="app-tile" onClick={() => setGame("chess")}>
            <span className="app-tile-icon"><MobileIcon name="study" /></span><strong>Шахматы</strong><small>Партия против бота</small>
          </a>
        </div>
      </div>}
      {page === "study" && <section className="offline-stack">
        {!displayRound && <>
          <div><h1>Учёба</h1><p>Выбери предмет для тренировки из пяти вопросов.</p></div>
          {hasOpenRound && <button type="button" className="choice-pill" onClick={() => setShowRound(true)}>Продолжить незаконченный тест</button>}
          <div className="app-quick-grid">
            {subjects.map((subject) => <button type="button" key={subject.id} className="app-tile text-left" onClick={() => openRound(subject)}>
              <span className="app-tile-icon">{symbols[subject.id]}</span><strong>{subject.name}</strong><small>{subject.questions.length} вопросов</small>
            </button>)}
          </div>
          <h2>Задачи с объяснениями</h2>
          {exercises.map(([subject, task, solution]) => <details key={subject} className="offline-panel">
            <summary>{subject}</summary><p>{task}</p><details className="mt-3"><summary>Показать разбор</summary><p>{solution}</p></details>
          </details>)}
        </>}
        {displayRound && <>
          <button type="button" className="choice-pill w-fit" onClick={() => setShowRound(false)}>‹ Все предметы</button>
          {currentQuestion ? <div className="offline-panel offline-stack">
            <div><p>{subjects.find((item) => item.id === round.subject).name} · {round.index + 1} из {round.ids.length}</p>
              <progress value={round.index + 1} max={round.ids.length} aria-label="Номер вопроса" /></div>
            <h1>{currentQuestion.prompt}</h1>
            {currentQuestion.options.map((option, index) => <button type="button" key={option} className="offline-choice" disabled={selection !== undefined}
              data-answer={selection === undefined ? undefined : index === currentQuestion.correct ? "correct" : index === selection ? "incorrect" : undefined}
              onClick={() => setStudy((previous) => answerQuestion(previous, index))}>
              <span>{String.fromCharCode(65 + index)}</span>{option}
            </button>)}
            {selection !== undefined && <div className="offline-stack" aria-live="polite">
              <p><strong>{selection === currentQuestion.correct ? "Верно." : "Есть ошибка."}</strong> {currentQuestion.explanation}</p>
              <button type="button" className="app-primary justify-center" onClick={advance}>{round.index + 1 === round.ids.length ? "Показать итог" : "Следующий вопрос"}</button>
            </div>}
          </div> : <div className="offline-panel offline-stack">
            <h1>Тренировка завершена</h1><p className="offline-result">{points} / {round.ids.length}</p>
            <p>{points === round.ids.length ? "Все ответы верны." : "Ошибки сохранены для повторения."}</p>
            <a className="app-primary w-fit" href="#progress">Открыть прогресс</a>
            {round.ids.map((id, index) => <details key={id}><summary>{questions[id].prompt}</summary>
              <p>Твой ответ: {questions[id].options[round.answers[index]]}</p>
              <p>Верный ответ: {questions[id].options[questions[id].correct]}. {questions[id].explanation}</p>
            </details>)}
          </div>}
        </>}
      </section>}
      {page === "progress" && <section className="offline-stack">
        <h1>Мой прогресс</h1>
        <div className="app-quick-grid">
          <div className="offline-panel"><strong className="offline-result">{xp} XP</strong><p>За первые верные ответы</p></div>
          <div className="offline-panel"><strong className="offline-result">{missed}</strong><p>Ошибок к повторению</p></div>
        </div>
        {nextReview && <button type="button" className="app-primary w-fit" onClick={() => openRound(nextReview, true)}>Повторить ошибки</button>}
        <h2>По предметам</h2>
        {subjectStats.map(({ subject, correct, missed, answered }) => <div className="offline-panel" key={subject.id}>
          <strong>{subject.name}</strong><p>Решено {correct} из {subject.questions.length} · Пройдено {answered} · Ошибок {missed}</p>
          <progress value={correct} max={subject.questions.length} aria-label={subject.name} />
          {missed > 0 && <button type="button" className="choice-pill mt-3" onClick={() => openRound(subject, true)}>Повторить {subject.name.toLowerCase()}</button>}
        </div>)}
      </section>}
      {page === "notes" && <section className="offline-stack">
        <div><h1>Заметки</h1><p>Запиши формулы, планы и свои решения. Черновик сохраняется автоматически.</p></div>
        <label className="sr-only" htmlFor="offline-notes">Текст заметки</label>
        <textarea id="offline-notes" className="offline-panel" rows="9" maxLength="20000" value={study.notes} placeholder="Начни писать…" onChange={(event) => setStudy({ ...study, notes: event.target.value })} />
        <p>{study.notes.length} / 20 000</p>
      </section>}
      {page === "games" && <section className="offline-stack">
        <h1>Мини-игры</h1>
        {Game ? <>
          <button type="button" className="choice-pill w-fit" onClick={() => setGame(null)}>‹ Все игры</button>
          <Suspense fallback={<p>Загрузка игры…</p>}><Game /></Suspense>
        </> : <div className="app-quick-grid">
          {[["chess", "Шахматы", "Бот с тремя уровнями"], ["network", "Сеть", "Соедини все узлы"], ["pulse", "Импульс", "Проверь реакцию"]].map(([id, title, description]) =>
            <button key={id} type="button" className="app-tile text-left" onClick={() => setGame(id)}><strong>{title}</strong><small>{description}</small></button>
          )}
        </div>}
      </section>}
    </main>
    <nav className="app-tabs" aria-label="Навигация"><div className="app-width app-tab-row">
      {tabs.map(([id, icon, label]) => <a key={id} href={"#" + id} aria-current={page === id ? "page" : undefined}>
        <span className="app-tab-icon"><MobileIcon name={icon} /></span><span>{label}</span>
      </a>)}
    </div></nav>
  </div>;
}
