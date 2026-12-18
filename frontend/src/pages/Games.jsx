import "./gameScenes.css";
import CatalogBar from "../components/CatalogBar";
import {useCatalog} from "../components/useCatalog";
import Mission from "../games/Missions";
import Hockey from "../games/Hockey.jsx";
import KnowledgeBattle from "../games/KnowledgeBattle";
import { Link, Navigate, useParams } from "react-router-dom";
import { useI18n } from "../context/useI18n";
import PageIntro from "../components/PageIntro";
import FriendDuel from "../games/FriendDuel";
import Classics from "../games/Classics";
import Arcade from "../games/Arcade";
import Arena from "../games/Arena";
import ChessModes from "../games/ChessModes";
import NetworkGame from "../games/NetworkGame";
import PulseGame from "../games/PulseGame";
import { EchoGame, OrbitGame, BalanceGame, MirrorGame, CodeGame } from "../games/MiniChallenges";
import WordLinksGame from "../games/WordLinksGame";

const catalog=[
 ["escape","Побег","Открой три замка космического шлюза","🔐"],
 ["repair","Исправление кода","Восстанови программы на Python","🛠️"],
 ["detective","Детектив","Установи виновника по уликам","🔎"],
 ["predict","Вывод кода","Предскажи результат работы Python","💻"],
 ["translate","Ошибки перевода","Исправь сообщения бортового переводчика","🌐"],
 ["layout","Вёрстка по макету","Повтори образец с помощью CSS","🎨"],
 ["station","Управление станцией","Сохрани ресурсы на восемь смен","🛰️"],
 ["auction","Аукцион знаний","Торги за вопросы для двоих без денег","🔨"]
];
const missions=catalog.map(([id,title,summary,symbol])=>({id,title,summary,symbol,tone:"blue",component:Mission}));

const GAMES = [
  ...missions,
  { id:"hockey", component:Hockey, title:"Аэрохоккей", summary:"До пяти голов с ботом или вдвоём на одном экране", symbol:"🏒", tone:"blue" },
  { id:"knowledge", component:KnowledgeBattle, title:"Битва знаний", summary:"Четыре темы и двенадцать вопросов для двоих", symbol:"🏆", tone:"rose" },
  { id: "cities", component: Arcade, title: "География по фото", summary: "Угадай четыре города по снимкам", symbol: "🌍", tone: "blue" },
  { id: "survivor", component: Arcade, title: "На выбывание", summary: "Математика для 2–20 игроков", symbol: "⚡", tone: "blue" },
  { id: "spyclass", component: Arcade, title: "Учебная мафия", summary: "Найди агента среди одноклассников", symbol: "🎭", tone: "blue" },
  { id: "fog", component: Arcade, title: "Шахматы в тумане", summary: "Доска с ограниченной видимостью для двоих", symbol: "♞", tone: "blue" },
  { id: "airlock", component: Arcade, title: "Шлюзы", summary: "Соедини две тайные подсказки", symbol: "🔐", tone: "blue" },
  { id: "cafe", component: Arcade, title: "Орбитальное кафе", summary: "Управляй ценами и запасами семь дней", symbol: "☕", tone: "blue" },
  { id: "jumper", component: Arcade, title: "Прыжок к звёздам", summary: "Восемь платформ с примерами", symbol: "🚀", tone: "blue" },
  { id: "pairs", component: Arcade, title: "Словарные пары", summary: "Отыщи английские слова и переводы", symbol: "🧠", tone: "blue" },
  { id: "logiccup", component: Arcade, title: "Турнир по логике", summary: "Три раунда загадок для компании", symbol: "🏆", tone: "blue" },
  { id: "maker", component: Arcade, title: "Конструктор мини-игр", summary: "Создай и запусти свою викторину", symbol: "🧩", tone: "blue" },

  { id: "arena", component: Arena, symbol: "⚡", tone: "blue" },
  { id: "duel", component: FriendDuel, symbol: "×", tone: "blue" },
  { id: "chess", component: ChessModes, symbol: "♞", tone: "blue" },
  { id: "cup", component: Classics, symbol: "♜", tone: "blue" },
  { id: "tactics", component: Classics, symbol: "♞", tone: "blue" },
  { id: "four", component: Classics, symbol: "♛", tone: "blue" },
  { id: "draughts", component: Classics, symbol: "◉", tone: "blue" },
  { id: "sudoku", component: Classics, symbol: "⑨", tone: "blue" },
  { id: "sea", component: Classics, symbol: "⚓", tone: "blue" },
  { id: "crossword", component: Classics, symbol: "▦", tone: "blue" },
  { id: "network", component: NetworkGame, symbol: "⌘", tone: "green" },
  { id: "pulse", component: PulseGame, symbol: "✦", tone: "rose" },
  { id: "echo", component: EchoGame, symbol: "◈", tone: "blue" },
  { id: "orbit", component: OrbitGame, symbol: "◎", tone: "green" },
  { id: "balance", component: BalanceGame, symbol: "±", tone: "rose" },
  { id: "mirror", component: MirrorGame, symbol: "◐", tone: "blue" },
  { id: "code", component: CodeGame, symbol: "⊞", tone: "green" },
  { id: "links", component: WordLinksGame, symbol: "⋈", tone: "rose" },
];

export default function Games() {
  const { t,lang } = useI18n();
  const {matches,bar}=useCatalog();
  const { gameId, matchId } = useParams();
  const game = GAMES.find((item) => item.id === gameId);

  if (gameId) {
    if (!game || (matchId && game.id !== "arena" && game.id !== "duel" && game.id !== "chess")) return <Navigate to="/games" replace />;
    const Game = game.component;
    return (
      <section className="mx-auto max-w-6xl space-y-5">
        <Link to="/games" className="text-sm font-semibold text-indigo-700 hover:underline dark:text-indigo-300">
          {t("games.back")}
        </Link>
        <PageIntro title={game.title||t("games." + game.id)} tone={game.tone} mark={game.symbol} />
        <Game key={matchId || game.id} />
      </section>
    );
  }

  const groups=[
    ["board","Настольные","Board games","Рӯимизӣ","chess fog tactics four draughts sea cup"],
    ["logic","Логика","Logic","Мантиқ","sudoku detective escape airlock network logiccup code"],
    ["words","Слова","Words","Калимаҳо","translate pairs crossword links"],
    ["dev","Программирование","Coding","Барномасозӣ","repair predict layout"],
    ["action","Реакция","Reflexes","Вокуниш","hockey jumper pulse orbit balance mirror echo"],
    ["more","Другие","Other","Дигар",""]
  ];
  const visible=GAMES.filter(item=>{
    const group=groups.find(g=>g[4].split(" ").includes(item.id))||groups[groups.length-1];
    return (!bar.active||bar.active===group[0])&&matches(item.id,item.title||t("games."+item.id),item.summary||t("games."+item.id+"Summary"));
  });
  return (
    <section className="mx-auto max-w-6xl space-y-6 ds-arcade">
      <PageIntro title={t("nav.games")} tone="rose" icon="games" />
      <CatalogBar {...bar} groups={groups.map(g=>[g[0],g[lang==="en"?2:lang==="tg"?3:1]])} results={visible.length} total={GAMES.length} games={visible}/>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {visible.map((item) => (
          <Link
            key={item.id}
            to={"/games/" + item.id}
            className={"game-card tone-" + item.tone + (missions.includes(item)?" mission-card":"")}
          >
            <div aria-hidden="true" className={"game-preview game-preview-" + item.id + (missions.includes(item)?"":" scene47")}>
              <span>{item.symbol}</span>
            </div>
            <div className="space-y-1 p-4">
              <h2 className="text-lg font-semibold">{item.title||t("games." + item.id)}</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">{item.summary||t("games." + item.id + "Summary")}</p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
