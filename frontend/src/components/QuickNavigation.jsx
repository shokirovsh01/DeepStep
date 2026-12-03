import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";
import "./quickNavigation.css";

const destinations = [
  ["/challenges", "nav.challenges", "викторина вопросы тест предмет quiz"],
  ["/daily", "daily.title", "ежедневное сегодня daily", true],
  ["/language-lab", "nav.language-lab", "грамматика русский английский grammar language"],
  ["/language-check", "quick.grammarCheck", "орфография пунктуация грамматика проверка текста"],
  ["/vocabulary", "quick.vocabulary", "словарь слова опечатки повторение английский русский vocabulary", true],
  ["/dictation", "quick.dictation", "письмо аудио диктант орфография listening"],
  ["/english-dialogues", "quick.dialogues", "разговор английский кафе поездка english"],
  ["/skill-map", "quick.skillMap", "освоение пробелы следующий навык"],
  ["/homework", "quick.homework", "расписание домашние задания черновики неделя", true],
  ["/typing", "quick.typing", "тайпинг набор скорость печати keyboard typing"],
  ["/adaptive-practice", "quick.adaptive", "уровень сложность задачи тренажёр"],
  ["/workshop", "quick.workshop", "задачи варианты алгебра физика химия worksheet"],
  ["/formulas", "quick.formulas", "формула расчет формула закон ома formula"],
  ["/formula-trainer", "quick.trainer", "формулы выучить запомнить тренажёр"],
  ["/units", "quick.units", "перевод единиц конвертер скорость температура converter"],
  ["/study-journal", "nav.study-journal", "спринт активность таймер календарь sprint"],
  ["/challenges?mode=study", "study.mode", "фото проверка решения физика химия алгебра"],
  ["/challenges?mode=written", "quiz.written", "эссе сочинение текст код"],
  ["/learning-paths", "quick.paths", "теория уроки темы обучение"],
  ["/laboratory", "quick.lab", "график опыт эксперимент simulator"],
  ["/study-tools", "nav.study-tools", "инструменты план тест по конспекту"],
  ["/notes-quiz", "quick.notesQuiz", "фото pdf конспект", true],
  ["/ai-quiz", "generate.title", "тест по своей теме генерация", true],
  ["/review-cards", "nav.review-cards", "флешкарточки повторение ошибки flashcards", true],
  ["/my-work", "nav.my-work", "работы разборы история", true],
  ["/assistant", "nav.assistant", "чат спросить ии assistant", true],
  ["/notes", "nav.notes", "тетрадь черновик notes", true],
  ["/groups", "nav.groups", "группа класс учитель", true],
  ["/live-quiz", "quick.live", "викторина комната код команда", true],
  ["/statistics", "nav.statistics", "прогресс баллы xp", true],
  ["/leaderboard", "nav.leaderboard", "рейтинг таблица топ leaderboard"],
  ["/games", "nav.games", "шахматы бот дуэль games"],
  ["/sandbox", "nav.sandbox", "код python javascript"],
  ["/profile", "nav.profile", "аккаунт настройки", true],
];

const normalize = (value) => value.toLowerCase().replaceAll("ё", "е").trim();
function readRecent() {
  try {
    const items = JSON.parse(localStorage.getItem("deepstep-recent-sections"));
    return Array.isArray(items) ? items.slice(0, 5) : [];
  } catch { return []; }
}

export default function QuickNavigation({ compact = false }) {
  const { user } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const dialog = useRef(null);
  const input = useRef(null);
  const trigger = useRef(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const [recent, setRecent] = useState(readRecent);
  const visible = destinations.filter(([, , , account]) => !account || user);
  const term = normalize(query);
  const matches = term ? visible.filter(([, key, tags]) => {
    const haystack = normalize(t(key) + " " + tags);
    return term.split(/\s+/).every((word) => haystack.includes(word));
  }) : [...recent.map((path) => visible.find(([entry]) => entry === path)).filter(Boolean),
    ...visible.filter(([entry]) => !recent.includes(entry))];
  const results = matches.slice(0, 8).map(([path, key]) => ({ path, title: t(key) }));
  if (user && term.length >= 2) results.push({ path: "/my-search?q=" + encodeURIComponent(query.trim()), title: t("quick.personal") });

  const show = useCallback(() => {
    if (dialog.current?.open) return;
    setQuery("");
    setSelected(0);
    dialog.current?.showModal();
    input.current?.focus();
  }, []);

  useEffect(() => {
    function hotkey(event) {
      if (event.defaultPrevented || event.repeat || event.key.toLowerCase() !== "k" || !(event.ctrlKey || event.metaKey)) return;
      if (document.querySelector("dialog[open]")) return;
      event.preventDefault();
      show();
    }
    window.addEventListener("keydown", hotkey);
    return () => window.removeEventListener("keydown", hotkey);
  }, [show]);

  function pick(item) {
    if (!item) return;
    if (destinations.some(([path]) => path === item.path)) {
      const next = [item.path, ...recent.filter((path) => path !== item.path)].slice(0, 5);
      setRecent(next);
      try { localStorage.setItem("deepstep-recent-sections", JSON.stringify(next)); } catch { /* Navigation works without storage. */ }
    }
    dialog.current?.close();
    navigate(item.path);
  }

  function keydown(event) {
    if (!results.length || !["ArrowUp", "ArrowDown", "Enter"].includes(event.key)) return;
    event.preventDefault();
    if (event.key === "Enter") { pick(results[Math.min(selected, results.length - 1)]); return; }
    setSelected((index) => (index + results.length + (event.key === "ArrowDown" ? 1 : -1)) % results.length);
  }

  return <>
    <button type="button" ref={trigger} className={compact ? "app-icon-btn" : "quick-nav-trigger"} onClick={show}
      aria-label={t("quick.title")} title={t("quick.title")} aria-haspopup="dialog">
      <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8">
        <circle cx="10.5" cy="10.5" r="5.5" /><path d="m15 15 4 4" />
      </svg>
      {!compact && <><span className="quick-nav-label">{t("quick.title")}</span><kbd>Ctrl K</kbd></>}
    </button>
    <dialog ref={dialog} className="quick-nav" aria-label={t("quick.title")} onClose={() => trigger.current?.focus({ preventScroll: true })}
      onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div className="quick-nav-inner">
        <header>
          <label htmlFor="quick-query" className="sr-only">{t("quick.title")}</label>
          <input autoComplete="off" id="quick-query" ref={input} type="search" maxLength={120} value={query}
            role="combobox" aria-expanded="true" aria-controls="quick-results"
            aria-activedescendant={results[selected] ? "quick-option-" + selected : undefined} placeholder={t("quick.placeholder")} onKeyDown={keydown} onChange={(event) => {
              setQuery(event.target.value);
              setSelected(0);
            }} />
          <button type="button" className="choice-pill" onClick={() => dialog.current?.close()} aria-label={t("shell.closeMenu")}>Esc</button>
        </header>
        <ul id="quick-results" role="listbox" aria-label={t("quick.title")}>
          {results.map((item, index) => <li key={item.path} role="presentation"><button type="button" role="option" id={"quick-option-" + index}
            aria-selected={index === selected} className="quick-nav-result"
            data-selected={index === selected} onPointerMove={() => setSelected(index)} onClick={() => pick(item)}>
            <span>{item.title}</span><span aria-hidden="true">↵</span>
          </button></li>)}
        </ul>
        {!results.length && <p role="status">{t("quick.empty")}</p>}
      </div>
    </dialog>
  </>;
}
