import { useEffect, useMemo, useRef, useState } from "react";
import { Chess } from "chess.js";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api, getAccessToken, websocketUrl } from "../api/client";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";
import ChessBoard, { MoveHistory, PromotionPicker } from "./ChessBoard";
import ChessStudio from "./ChessStudio";
import {downloadGame} from "./studioChess";
import ChessGame from "./ChessGame";
import ChessCoach from "./ChessCoach";
import ChessTrainer from "./ChessTrainer";

const chessPath = "/games/chess";
const lobbyPath = chessPath + "/online";
const historyPath = chessPath + "/history";
const endpoint = "/games/chess/";
const requestTimeout = 12000;
const timeControls = [60, 180, 300, 600, 900, 0];

function controlLabel(seconds, t) {
  return seconds ? t("chess.minutes").replace("{minutes}", seconds / 60) : t("chess.untimed");
}

export default function ChessModes() {
  const { matchId } = useParams();
  const learning = matchId === "learn";
  const history = matchId === "history";
  const { t } = useI18n();

  return (
    <div className="space-y-5">
      <nav className="choice-pills" aria-label={t("games.chess")}>
        {["cup","tactics","four"].map(id=><Link key={id} className="choice-pill" to={"/games/"+id}>{t("games."+id)}</Link>)}
        <Link to={chessPath} className="choice-pill aria-[current=page]:border-indigo-400 aria-[current=page]:bg-indigo-500/15"
          aria-current={!matchId ? "page" : undefined}>{t("chess.withBot")}</Link>
        <Link to={lobbyPath} className="choice-pill aria-[current=page]:border-indigo-400 aria-[current=page]:bg-indigo-500/15"
          aria-current={matchId && matchId!=="studio" && !learning && !history ? "page" : undefined}>{t("chess.withFriend")}</Link>
        <Link to={chessPath + "/learn"} className="choice-pill aria-[current=page]:border-indigo-400 aria-[current=page]:bg-indigo-500/15"
          aria-current={learning ? "page" : undefined}>{t("chess.learn")}</Link>
        <Link to={historyPath} className="choice-pill aria-[current=page]:border-indigo-400 aria-[current=page]:bg-indigo-500/15"
          aria-current={history ? "page" : undefined}>{t("chess.history")}</Link>
        <Link className="choice-pill" to={chessPath+"/studio"} aria-current={matchId==="studio"?"page":undefined}>Студия · клубы и рейтинг</Link>
      </nav>
      {matchId==="studio"?<ChessStudio/>:learning ? <ChessTrainer /> : matchId ? <ChessOnline matchId={matchId} /> : <ChessGame />}
    </div>
  );
}

function ChessOnline({ matchId }) {
  const { user, loading } = useAuth();
  const { t } = useI18n();
  if (loading) return <p role="status">{t("common.loading")}</p>;
  if (!user) {
    return (
      <div className="glass-panel max-w-xl space-y-3 rounded-2xl p-5">
        <p>{t("chess.signInPlay")}</p>
        <Link to="/login" state={{ next: chessPath + "/" + matchId }} className="gradient-btn inline-block px-4 py-2">
          {t("nav.login")}
        </Link>
      </div>
    );
  }

  if (matchId === "history") return <ChessHistory key={user.username} />;
  return matchId === "online" ? <ChessLobby key={user.username} /> : <ChessRoom key={matchId + ":" + user.username} matchId={matchId} />;
}

function ChessHistory() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number.parseInt(params.get("page"), 10) || 1);
  const [loaded, setLoaded] = useState(null);
  const current = loaded?.page === page ? loaded : null;

  useEffect(() => {
    const request = new AbortController();
    api(endpoint + "history/?page=" + page, { signal: request.signal })
      .then((data) => { if (!request.signal.aborted) setLoaded({ page, data }); })
      .catch(() => { if (!request.signal.aborted) setLoaded({ page, failed: true }); });
    return () => request.abort();
  }, [page]);

  return <section className="glass-panel max-w-4xl space-y-4 rounded-2xl p-4 sm:p-5">
    <h2 className="text-xl font-bold">{t("chess.history")}</h2>
    {!current && <p role="status">{t("common.loading")}</p>}
    {current?.failed && <p role="alert">{t("duel.error")}</p>}
    {current?.data && <>
      {current.data.results.length === 0 && <p>{t("chess.historyEmpty")}</p>}
      <ul className="grid gap-2 sm:grid-cols-2">
        {current.data.results.map((item) => <li key={item.id}>
          <Link className="desk-format h-full" to={chessPath + "/" + item.id}>
            <div className="min-w-0">
              <strong className="block break-words">{item.white_name} · {item.black_name}</strong>
              <span className="block text-sm">{t(item.result === "draw" ? "chess.draw"
                : item.result === item.side ? "duel.won" : "duel.lost")} · {controlLabel(item.time_control, t)}</span>
              <time dateTime={item.updated_at} className="block text-xs">{new Date(item.updated_at).toLocaleDateString()}</time>
            </div>
            <span aria-hidden="true">→</span>
          </Link>
        </li>)}
      </ul>
      {(current.data.previous || current.data.next) && <nav className="choice-pills" aria-label={t("chess.history")}>
        {current.data.previous && <button className="choice-pill" type="button"
          onClick={() => setParams({ page: page - 1 })}>{t("chess.previousPage")}</button>}
        <span className="self-center text-sm">{page}</span>
        {current.data.next && <button className="choice-pill" type="button"
          onClick={() => setParams({ page: page + 1 })}>{t("chess.nextPage")}</button>}
      </nav>}
    </>}
  </section>;
}

function ChessLobby() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [timeControl, setTimeControl] = useState(300);
  const [opponent, setOpponent] = useState("");
  const [matches, setMatches] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    api(endpoint, { signal: controller.signal })
      .then(setMatches)
      .catch(() => { if (!controller.signal.aborted) setError("duel.error"); });
    return () => controller.abort();
  }, []);

  async function create() {
    setBusy(true);
    setError("");
    try {
      const created = await api(endpoint, { method: "POST", body: { time_control: timeControl, opponent: opponent.trim() }, signal: AbortSignal.timeout?.(requestTimeout) });
      navigate(chessPath + "/" + created.id);
    } catch {
      setError("duel.error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-5">
      <div className="glass-panel space-y-3 rounded-2xl p-5">
        <p>{t("chess.onlineIntro")}</p>
        <label className="grid max-w-xs gap-1 text-sm font-semibold">
          {t("chess.timeControl")}
          <select className="rounded-lg border border-slate-400 bg-white px-3 py-2 text-slate-900 dark:bg-slate-900 dark:text-slate-100"
            value={timeControl} onChange={(event) => setTimeControl(Number(event.target.value))}>
            {timeControls.map((seconds) => <option value={seconds} key={seconds}>{controlLabel(seconds, t)}</option>)}
          </select>
        </label>
        <label className="grid max-w-xs gap-1 text-sm font-semibold">
          {t("chess.opponent")}
          <input className="rounded-lg border border-slate-400 bg-white px-3 py-2 text-slate-900 dark:bg-slate-900 dark:text-slate-100"
            value={opponent} onChange={(event) => setOpponent(event.target.value)} maxLength={150} autoComplete="off" />
        </label>
        <button type="button" onClick={create} disabled={busy} className="gradient-btn px-4 py-2">
          {t("chess.create")}
        </button>
        <Link to={historyPath} className="choice-pill ml-2 inline-flex">{t("chess.history")}</Link>
      </div>
      {error && <p role="alert">{t(error)}</p>}
      {!matches && !error && <p role="status">{t("common.loading")}</p>}
      {matches?.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-semibold">{t("duel.matches")}</h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {matches.map((item) => (
              <li key={item.id}>
                <Link className="desk-format h-full" to={chessPath + "/" + item.id}>
                  <div className="min-w-0">
                    <strong className="block break-words">{item.white_name} · {item.black_name || t("duel.waiting")}</strong>
                    <span className="block text-sm">{controlLabel(item.time_control, t)}</span>
                    {item.result && <span className="block text-sm">{t("duel.finished")}</span>}
                  </div>
                  <span aria-hidden="true">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function newest(current, next) {
  return !current || next.revision >= current.revision ? { ...next, receivedAt: performance.now() } : current;
}

function ChessRoom({ matchId }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [match, setMatch] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);
  const url = endpoint + matchId + "/";

  const [followRematch, setFollowRematch] = useState(false);
  const isPlayer = Boolean(match?.side);
  const rematchId = match?.rematch_id;

  useEffect(() => {
    if (followRematch && rematchId) navigate(chessPath + "/" + rematchId);
  }, [followRematch, navigate, rematchId]);

  useEffect(() => {
    if (rematchId) return;
    let active = true;
    let socket;
    let socketDeadline;
    let ready = false;
    let retryAt = 0;
    let refreshTimer;
    let request;
    let refreshAgain = false;
    let revision = -1;

    function connect() {
      const token = getAccessToken();
      if (!token || !isPlayer || socket || Date.now() < retryAt) return;

      try {
        socket = new WebSocket(websocketUrl(`/ws/chess/${matchId}/`));
      } catch {
        retryAt = Date.now() + 5000;
        return;
      }

      const connection = socket;
      socketDeadline = window.setTimeout(() => connection.close(), 8000);
      connection.onopen = () => {
        if (active) connection.send(JSON.stringify({ token }));
      };
      connection.onmessage = ({ data }) => {
        if (!active) return;
        const event = JSON.parse(data);
        if (event.type === "ready") {
          ready = true;
          window.clearTimeout(socketDeadline);
          refresh();
        } else if (event.type === "changed" && event.revision > revision) {
          refresh();
        }
      };
      connection.onclose = () => {
        window.clearTimeout(socketDeadline);
        socket = undefined;
        if (!active) return;
        ready = false;
        retryAt = Date.now() + 4000;
        refresh();
      };
    }

    async function refresh() {
      window.clearTimeout(refreshTimer);
      if (request) {
        refreshAgain = true;
        return;
      }

      request = new AbortController();
      const controller = request;
      const deadline = window.setTimeout(() => controller.abort(), requestTimeout);
      let delay;
      try {
        const data = await api(url, { signal: controller.signal });
        if (!active) return;
        revision = Math.max(revision, data.revision);
        setMatch((current) => newest(current, data));
        setLoadError("");
        if (!data.rematch_id) {
          connect();
          delay = ready ? (data.result ? 12000 : 30000) : document.hidden ? 10000 : 1600;
        }
      } catch (failure) {
        if (!active) return;
        setLoadError(failure.status === 404 ? "chess.missing" : "duel.error");
        if (failure.status !== 404) delay = 3000;
      } finally {
        window.clearTimeout(deadline);
        request = undefined;
        if (active && delay) {
          if (refreshAgain) {
            refreshAgain = false;
            refresh();
          } else {
            refreshTimer = window.setTimeout(refresh, delay);
          }
        }
      }
    }

    function resync() {
      if (!document.hidden) refresh();
    }

    refresh();
    window.addEventListener("online", resync);
    document.addEventListener("visibilitychange", resync);
    return () => {
      active = false;
      request?.abort();
      socket?.close();
      window.clearTimeout(refreshTimer);
      window.clearTimeout(socketDeadline);
      window.removeEventListener("online", resync);
      document.removeEventListener("visibilitychange", resync);
    };
  }, [url, matchId, isPlayer, rematchId]);

  async function submit(action, move) {
    if (action === "rematch") setFollowRematch(true);
    setBusy(true);
    setActionError("");
    try {
      const data = await api(action === "rematch" ? url + "rematch/" : action ? url + "action/" : url, {
        method: "POST",
        body: action && action !== "rematch" ? { action, revision: match.revision, move } : undefined,
        signal: AbortSignal.timeout?.(requestTimeout),
      });
      setMatch((current) => newest(current, data));
      setLoadError("");
    } catch (failure) {
      if (failure.status === 409 && failure.data?.fen) {
        setMatch((current) => newest(current, failure.data));
      } else {
        setActionError(failure.status === 404 ? "chess.missing"
          : failure.data?.code === "illegal_move" ? "chess.illegal" : "duel.error");
      }
    } finally {
      setBusy(false);
    }
  }

  if (!match || loadError === "chess.missing") return <p role={loadError ? "alert" : "status"}>{t(loadError || "common.loading")}</p>;

  return (
    <div className="space-y-4">
      {(loadError || actionError) && <p role="alert">{t(actionError || loadError)}</p>}
      {!match.side ? (
        <div className="glass-panel max-w-xl space-y-3 rounded-2xl p-5">
          <p>{t("chess.invited").replace("{name}", match.white_name)}</p>
          <p className="text-sm">{controlLabel(match.time_control, t)}</p>
          <button type="button" disabled={busy} onClick={() => submit()} className="gradient-btn px-4 py-2">
            {t("duel.join")}
          </button>
        </div>
      ) : (
        <ChessMatchBoard key={match.id} match={match} busy={busy} onAction={submit} />
      )}
    </div>
  );
}

function InviteLink({ matchId }) {
  const { t } = useI18n();
  const input = useRef(null);
  const [copied, setCopied] = useState(false);
  const href = new URL(chessPath + "/" + matchId, window.deepStepApiBase || window.location.origin).href;

  async function copy() {
    try {
      await navigator.clipboard.writeText(href);
      setCopied(true);
    } catch {
      input.current.focus();
      input.current.select();
    }
  }

  return (
    <div className="space-y-2">
      <input ref={input} readOnly value={href} aria-label={t("duel.share")}
        className="w-full rounded-lg border border-slate-400 px-2 py-1.5 text-sm" />
      <button type="button" className="choice-pill" onClick={copy}>{t(copied ? "duel.copied" : "duel.share")}</button>
    </div>
  );
}

function ClockPair({ match, running, busy, onFlag }) {
  const { t } = useI18n();
  const [now, setNow] = useState(() => performance.now());
  const nextFlag = useRef(0);
  const { clocks, receivedAt, turn } = match;

  useEffect(() => {
    if (!running || !clocks) return;
    const timer = window.setInterval(() => {
      const tick = performance.now();
      setNow(tick);
      if (!busy && tick >= nextFlag.current && tick - receivedAt >= clocks[turn]) {
        nextFlag.current = tick + 2400;
        onFlag("flag");
      }
    }, 125);
    return () => window.clearInterval(timer);
  }, [busy, clocks, onFlag, receivedAt, running, turn]);

  if (!clocks) return null;
  return <div className="mb-3 grid grid-cols-2 gap-2" aria-label={t("chess.timeControl")}>
    {(match.side === "b" ? ["b", "w"] : ["w", "b"]).map((side) => {
      const ticking = running && side === turn;
      const elapsed = ticking ? Math.max(0, now - receivedAt) : 0;
      const seconds = Math.ceil(Math.max(0, clocks[side] - elapsed) / 1000);
      const value = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
      return <div key={side} data-clock={side} data-active={ticking}
        className={`rounded-xl border p-2 sm:px-3 ${ticking ? "border-emerald-500 bg-emerald-500/15" : "glass-panel border-slate-400/40"}`}>
        <span className="block text-xs">{t(side === "w" ? "chess.white" : "chess.black")}</span>
        <strong className={`text-xl tabular-nums ${ticking && seconds <= 15 ? "text-red-700 dark:text-red-300" : ""}`}>{value}</strong>
      </div>;
    })}
  </div>;
}

function RematchControl({ match, busy, onAction }) {
  const { t } = useI18n();
  if (match.rematch_id) {
    return <Link className="gradient-btn inline-flex px-4 py-2"
      to={chessPath + "/" + match.rematch_id}>{t("chess.openRematch")}</Link>;
  }

  const waiting = match.rematch_requested === match.side;
  const offered = Boolean(match.rematch_requested) && !waiting;
  return <div className="space-y-2">
    {waiting && <p role="status" className="text-sm">{t("chess.rematchWaiting")}</p>}
    {offered && <p role="status" className="text-sm">{t("chess.rematchOffered")}</p>}
    <button type="button" className="gradient-btn px-4 py-2" disabled={busy || waiting} onClick={() => onAction("rematch")}>
      {t(offered ? "chess.acceptRematch" : "chess.offerRematch")}
    </button>
  </div>;
}

function ChessMatchBoard({ match, busy, onAction }) {
  const { t } = useI18n();
  const game = useMemo(() => new Chess(match.fen), [match.fen]);
  const [selected, setSelected] = useState(null);
  const [promotion, setPromotion] = useState([]);
  const [preview, setPreview] = useState(null);
  const boardRef = useRef(null);
  const positions = useMemo(() => {
    if (!match.result) return [];
    const board = new Chess();
    const frames = [{ fen: board.fen(), move: null }];
    for (const move of match.moves) {
      const played = board.move({ from: move.uci.slice(0, 2), to: move.uci.slice(2, 4),
        promotion: move.uci[4] });
      frames.push({ fen: board.fen(), move: played });
    }
    return frames;
  }, [match.moves, match.result]);
  const frame = preview === null ? null : positions[preview.ply];
  const displayed = useMemo(() => frame ? new Chess(frame.fen) : game, [frame, game]);
  const ply = preview?.ply ?? match.moves.length;
  const active = Boolean(match.black_name) && !match.result;
  const myTurn = active && match.turn === match.side;
  const moves = selected && myTurn ? game.moves({ square: selected, verbose: true }) : [];
  const previous = match.moves.at(-1)?.uci;
  const lastMove = previous ? { from: previous.slice(0, 2), to: previous.slice(2, 4) } : null;

  function play(move) {
    setPromotion([]);
    setSelected(null);
    onAction("move", move.from + move.to + (move.promotion || ""));
  }

  function chooseSquare(square) {
    const choices = moves.filter((move) => move.to === square);
    if (choices.length > 1) setPromotion(choices);
    else if (choices.length) play(choices[0]);
    else setSelected(square !== selected && game.get(square)?.color === match.side ? square : null);
  }

  const status = match.result === "draw" ? "chess.draw"
    : match.result ? (match.result === match.side ? "duel.won" : "duel.lost")
    : !active ? "duel.waiting"
    : myTurn ? (game.isCheck() ? "chess.inCheck" : "chess.yourTurn") : "duel.otherTurn";

  return (
    <div className="grid max-w-5xl gap-5 lg:grid-cols-[minmax(0,35rem)_minmax(0,1fr)]">
      <div ref={boardRef}>
        <p role="status" className="mb-3 font-semibold text-indigo-700 dark:text-indigo-300">{t(status)}</p>
        {match.result&&<button className="choice-pill" onClick={()=>downloadGame(match)}>Скачать PGN</button>}
        <ClockPair match={match} running={active} busy={busy} onFlag={onAction} />
        <ChessBoard game={displayed} selected={selected} moves={moves}
          lastMove={preview?.suggestion || (frame ? frame.move : lastMove)} flipped={match.side === "b"}
          waiting={active && !myTurn && !busy && !promotion.length} side={match.side} ply={match.moves.length}
          disabled={!myTurn || busy || promotion.length > 0} onPlay={play} onPromote={setPromotion} onSquare={chooseSquare} />
        {match.result && match.moves.length > 0 && <div className="mt-3 space-y-2">
          <p className="text-sm" role="status">{preview?.suggestion
            ? t("chess.beforeMistake").replace("{move}", Math.floor(ply / 2) + 1)
            : t("chess.replayCount").replace("{current}", ply).replace("{total}", match.moves.length)}</p>
          <div className="choice-pills" aria-label={t("chess.replay")}>
            <button type="button" className="choice-pill" disabled={ply === 0}
              onClick={() => setPreview({ ply: 0 })}>{t("chess.replayStart")}</button>
            <button type="button" className="choice-pill" disabled={ply === 0}
              onClick={() => setPreview({ ply: ply - 1 })}>{t("chess.replayBack")}</button>
            <button type="button" className="choice-pill" disabled={ply === match.moves.length}
              onClick={() => setPreview(ply + 1 === match.moves.length ? null : { ply: ply + 1 })}>{t("chess.replayNext")}</button>
            <button type="button" className="choice-pill" disabled={preview === null}
              onClick={() => setPreview(null)}>{t("chess.replayEnd")}</button>
          </div>
        </div>}
      </div>
      <div className="space-y-4">
        <div className="glass-panel space-y-3 rounded-2xl p-4">
          <dl className="space-y-1 break-words text-sm">
            <div><dt className="inline font-semibold">{t("chess.white")} · </dt><dd className="inline">{match.white_name}</dd></div>
            <div><dt className="inline font-semibold">{t("chess.black")} · </dt><dd className="inline">{match.black_name || t("duel.waiting")}</dd></div>
          </dl>
          {!match.black_name && <InviteLink matchId={match.id} />}
          {active && (
            <div className="choice-pills">
              {myTurn && match.can_claim_draw && <button type="button" className="choice-pill" disabled={busy} onClick={() => onAction("claim_draw")}>{t("chess.claimDraw")}</button>}
              <button type="button" className="choice-pill" disabled={busy}
                onClick={() => { if (window.confirm(t("chess.resignConfirm"))) onAction("resign"); }}>
                {t("chess.resign")}
              </button>
            </div>
          )}
          {match.reason === "checkmate" && <p className="text-sm">{t("chess.mate")}</p>}
          {match.reason === "timeout" && <p className="text-sm">{t("chess.timeout")}</p>}
          <Link to={match.result ? historyPath : lobbyPath} className="choice-pill inline-flex">
            {t(match.result ? "chess.history" : "duel.matches")}
          </Link>
          {match.result && match.black_name && <RematchControl match={match} busy={busy} onAction={onAction} />}
        </div>
        <PromotionPicker choices={promotion} onPick={play} onCancel={() => setPromotion([])} disabled={busy} />
        {match.result && <ChessCoach finished side={match.side} cacheKey={[match.id, match.moves.length, match.side].join(":")}
          history={match.moves.map((move) => move.san).join(" ")} previewing={preview !== null}
          onPreview={(item) => {
            setPreview(item ? { ply: item.ply, suggestion: item.move } : null);
            boardRef.current?.scrollIntoView({ block: "nearest" });
          }} />}
        <MoveHistory moves={match.moves.map((move) => move.san)} />
      </div>
    </div>
  );
}

