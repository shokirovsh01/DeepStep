import { useCallback, useEffect, useRef, useState } from "react";
import "./finder.css";
import LearningIcon from "./LearningIcon";
import { studyToolGroups } from "./studyToolCatalog";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";
import "./quickNavigation.css";

const destinations = [
  ["/orbit#crew","orbit.crew","космонавт питомцы лисёнок артефакты гараж подарки коллекции темы магазин планета crew pets",true],
  ["/games/arena", "games.arena", "гонка печать битва математика головоломка дуэль соревнования зритель повторы typing race"],
  ["/games/cup", "games.cup", "Шахматный турнир Chess tournament"],
  ["/games/tactics", "games.tactics", "Шахматные задачи Chess puzzles"],
  ["/games/four", "games.four", "Шахматы на четверых Four-player chess"],
  ["/games/draughts", "games.draughts", "Шашки Draughts"],
  ["/games/sudoku", "games.sudoku", "Судоку Sudoku"],
  ["/games/sea", "games.sea", "Морской бой Battleship"],
  ["/games/crossword", "games.crossword", "Кроссворды Crosswords"],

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
  ["/subjects", "nav.subjects", "таблица менделеева геометрия микроскоп анатомия история глобус электрические цепи музыка"], ["/school", "nav.school", "учитель школа урок родители центр учёба оценки домашняя работа журнал", true], ["/academy", "nav.academy", "учёба экзамены расписание контрольная библиотека устный счёт НТЦ"], ["/career", "nav.career", "карьера профессии проекты портфолио собеседование career"], ["/world", "nav.world", "мир город станция фильм капсула профессии гонка восстановление"], ["/plans", "nav.plans", "тарифы подписки free pro ultra облачные проекты"], ["/universe", "nav.universe", "Universe Live DeepStep OS Academy Creator Digital Twin курсы вселенная рабочий стол двойник"], ["/personal", "nav.personal", "настройки голос горячие клавиши дислексия звуки главная"], ["/social", "nav.social", "клубы исследования опросы преподаватели команда мероприятия кинозал подписки social",true], ["/channels", "nav.channels", "каналы подписки channels"], ["/friends", "nav.friends", "друзья заявки friends"],
  ["/leaderboard", "nav.leaderboard", "рейтинг таблица топ leaderboard"],
  ["/games", "nav.games", "шахматы бот дуэль games"],
  ["/astronomy#sky","Планетарий","звезды телескоп карта неба созвездия календарь затмения"], ["/astronomy", "Астрономия", "планеты звезды космос солнечная система 3d галактики луна астрономия"], ["/astronomy#dig", "Археология", "раскопки музей артефакты"],
  ["/sandbox", "nav.sandbox", "код python javascript html css sql rust c++ go"],
  ["/profile", "nav.profile", "аккаунт настройки", true],
];

const tools = studyToolGroups.flatMap(group => group.tools);
const icons = Object.fromEntries(tools.map(tool => ["/"+tool.slug,tool.icon]));
Object.assign(icons,{"/orbit#crew":"astronomy","/sandbox":"web","/assistant":"assistant","/materials":"written","/study-tools":"studyTools","/dev-lab":"javascript","/academy":"calendarPlan","/career":"learningPath","/subjects":"physics","/friends":"dialogues","/games":"games","/my-search":"search","/challenges":"quiz","/dashboard":"school","/typing":"web","/channels":"dialogues"});
for (const tool of tools) {
  const path="/"+tool.slug;
  if(!destinations.some(([url])=>url===path)) destinations.push([path,tool.title,tool.slug]);
}
if(!destinations.some(([url])=>url==="/dev-lab")) destinations.push(["/dev-lab","nav.devLab","docker git linux"]);
const subjectNames=["Таблица Менделеева","Геометрия в 3D","Микроскоп","Анатомия","Историческая шкала","Глобус","Электрические цепи","Музыкальный тренажёр"];
const subjectIcons=["study","geometry","biology","school","history","geography","physics","music"];
subjectNames.forEach((name,i)=>{
  const path="/subjects?tab="+i;
  icons[path]=subjectIcons[i];
  destinations.push([path,"nav.subjects",name+" "+subjectIcons[i]]);
});
function titleFor(path,key,t){
 if(path.startsWith("/astronomy"))return key;
 return path.startsWith("/subjects?")?subjectNames[Number(path.split("=")[1])]:t(key);
}
function findSections(visible,term,t){
 const words=normalize(term).split(/\s+/);
 return visible.map(entry=>{
  const [path,key,tags]=entry;
  const title=normalize(titleFor(path,key,t));
  const tool=tools.find(item=>"/"+item.slug===path);
  const full=normalize([title,tags,path,tool?t(tool.hint):""].join(" "));
  return {entry,score:title===term?3:title.startsWith(term)?2:title.includes(term)?1:0,full};
 }).filter(item=>words.every(word=>item.full.includes(word))).sort((a,b)=>b.score-a.score).map(item=>item.entry);
}
function EntryIcon({path}){
 return <LearningIcon name={icons[path]||"literature"} bare/>;
}
const shortcuts=["/study-tools","/sandbox","/assistant","/materials","/subjects","/academy","/career","/dev-lab"];
export function StudyFinder(){
 const {user}=useAuth(),{t}=useI18n();
 const [query,change]=useState("");
 const navigate=useNavigate();
 const visible=destinations.filter(([, , ,account])=>!account||user);
 const term=normalize(query);
 const results=term?findSections(visible,term,t):shortcuts.map(path=>visible.find(([url])=>path===url)).filter(Boolean);
 return <section className="study-finder" aria-label={t("quick.title")}>
  <label><LearningIcon name="search" bare/><input type="search" aria-label={t("quick.title")} placeholder={t("quick.placeholder")} value={query} onChange={e=>change(e.target.value)} onKeyDown={e=>{
   if(e.key==="Enter"&&!e.nativeEvent.isComposing&&term&&results.length)navigate(results[0][0]);
   if(e.key==="Escape")change("");
  }}/></label>
  <div className="finder-links">{results.map(([path,key])=><Link key={path} to={path}><EntryIcon path={path}/>{titleFor(path,key,t)}</Link>)}</div>
  {!results.length&&<p role="status">{t("quick.empty")}</p>}
 </section>;
}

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
  const matches = term ? findSections(visible,term,t) : [...recent.map((path) => visible.find(([entry]) => entry === path)).filter(Boolean),
    ...visible.filter(([entry]) => !recent.includes(entry))];
  const results = matches.slice(0, 8).map(([path, key]) => ({ path, title: titleFor(path,key,t) }));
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
            <span className="result-name"><EntryIcon path={item.path}/>{item.title}</span><span aria-hidden="true">↵</span>
          </button></li>)}
        </ul>
        {!results.length && <p role="status">{t("quick.empty")}</p>}
      </div>
    </dialog>
  </>;
}

