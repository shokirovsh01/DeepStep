import { Link, Navigate, useParams } from "react-router-dom";
import { useI18n } from "../context/useI18n";
import PageIntro from "../components/PageIntro";
import FriendDuel from "../games/FriendDuel";
import ChessGame from "../games/ChessGame";
import NetworkGame from "../games/NetworkGame";
import PulseGame from "../games/PulseGame";
import { EchoGame, OrbitGame, BalanceGame, MirrorGame, CodeGame } from "../games/MiniChallenges";
import WordLinksGame from "../games/WordLinksGame";

const GAMES = [
  { id: "duel", component: FriendDuel, symbol: "×", tone: "blue" },
  { id: "chess", component: ChessGame, symbol: "♞", tone: "blue" },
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
  const { t } = useI18n();
  const { gameId, matchId } = useParams();
  const game = GAMES.find((item) => item.id === gameId);

  if (gameId) {
    if (!game || (matchId && game.id !== "duel")) return <Navigate to="/games" replace />;
    const Game = game.component;
    return (
      <section className="mx-auto max-w-6xl space-y-5">
        <Link to="/games" className="text-sm font-semibold text-indigo-700 hover:underline dark:text-indigo-300">
          {t("games.back")}
        </Link>
        <PageIntro title={t("games." + game.id)} tone={game.tone} mark={game.symbol} />
        <Game key={matchId || game.id} />
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-6xl space-y-6">
      <PageIntro title={t("nav.games")} tone="rose" mark="♞" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {GAMES.map((item) => (
          <Link
            key={item.id}
            to={"/games/" + item.id}
            className={"game-card tone-" + item.tone}
          >
            <div aria-hidden="true" className={"game-preview game-preview-" + item.id}>
              <span>{item.symbol}</span>
            </div>
            <div className="space-y-1 p-4">
              <h2 className="text-lg font-semibold">{t("games." + item.id)}</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">{t("games." + item.id + "Summary")}</p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
