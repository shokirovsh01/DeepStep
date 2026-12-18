import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";

const endpoint = "/games/duels/";
const path = "/games/duel/";

export default function FriendDuel() {
  const { t } = useI18n();
  const { user, loading } = useAuth();
  const { matchId } = useParams();
  const navigate = useNavigate();
  const [state, setState] = useState(null);
  const [matches, setMatches] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [share, setShare] = useState(false);
  const username = user?.username;
  const url = matchId ? endpoint + matchId + "/" : endpoint;
  const match = state?.id === matchId ? state : null;

  useEffect(() => {
    if (!username) return;
    let active = true;
    let timer;
    async function refresh() {
      try {
        const data = await api(url);
        if (!active) return;
        if (matchId) {
          setState((previous) => {
            if (previous?.id !== data.id) return data;
            const stale = data.board.split(".").length > previous.board.split(".").length
              || (previous.mark && !data.mark) || (previous.guest_name && !data.guest_name);
            return stale ? previous : data;
          });
          if (!data.outcome) timer = setTimeout(refresh, 2000);
        } else setMatches(data);
      } catch (failure) {
        if (!active) return;
        setError(failure.status === 404 ? "duel.missing" : "duel.error");
        if (matchId && failure.status !== 404) timer = setTimeout(refresh, 3000);
      }
    }
    refresh();
    return () => { active = false; clearTimeout(timer); };
  }, [username, url, matchId]);

  async function act(action) {
    setBusy(true);
    setError("");
    try {
      const data = await api(url + (action ? "move/" : ""), { method: "POST", body: action });
      if (matchId) setState(data);
      else navigate(path + data.id);
    } catch (failure) {
      if (failure.status === 409 && failure.data?.board) setState(failure.data);
      setError(failure.status === 404 ? "duel.missing" : "duel.error");
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(window.location.origin + path + matchId);
      setCopied(true);
    } catch {
      setShare(true);
    }
  }

  if (loading) return <p role="status">{t("common.loading")}</p>;
  if (!user) return <Link to="/login" state={{ next: matchId ? path + matchId : "/games/duel" }} className="choice-pill">{t("nav.login")}</Link>;
  if (!matchId) return (
    <div className="duels74 space-y-4">
      <p>{t("duel.intro")}</p>
      <button type="button" onClick={() => act()} disabled={busy} className="gradient-btn rounded-xl px-4 py-2">{t("duel.create")}</button>
      {error && <p role="alert">{t(error)}</p>}
      {!matches ? <p role="status">{t("common.loading")}</p> : matches.length > 0 && (
        <section>
          <h2 className="mb-2 font-bold">{t("duel.matches")}</h2>
          <ul className="space-y-2">
            {matches.map((item) => (
              <li key={item.id}>
                <Link className="choice-pill inline-flex" to={path + item.id}>
                  {item.host_name} × {item.guest_name || t("duel.waiting")}
                  {item.outcome && " · " + t("duel.finished")}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
  if (!match) return <p role={error ? "alert" : "status"}>{t(error || "common.loading")}</p>;

  const canMove = match.guest_name && !match.outcome && match.turn === match.mark && !busy;
  const summary = match.outcome === "draw" ? "duel.draw" :
    match.outcome ? (match.outcome === match.mark ? "duel.won" : "duel.lost") :
    !match.guest_name ? "duel.waiting" : match.turn === match.mark ? "duel.yourTurn" : "duel.otherTurn";

  return (
    <div className="space-y-4">
      <Link to="/games/duel" className="choice-pill inline-flex">{t("duel.matches")}</Link>
      <p className="font-semibold">{match.host_name} (X) {match.guest_name && " · " + match.guest_name + " (O)"}</p>
      {error && <p role="alert">{t(error)}</p>}
      {!match.mark ? <button type="button" disabled={busy} onClick={() => act()}
        className="gradient-btn rounded-xl px-4 py-2">{t("duel.join")}</button> : (
        <>
          <p role="status">{t(summary)}</p>
          {!match.guest_name && (
            <div className="space-y-2">
              <button type="button" className="choice-pill" onClick={copy}>{t(copied ? "duel.copied" : "duel.share")}</button>
              {share && <input readOnly value={window.location.origin + path + matchId}
                aria-label={t("duel.share")} className="block w-full max-w-lg rounded-lg border px-2 py-1" />}
            </div>
          )}
          <div className="duel-board" aria-label={t("games.duel")} role="group">
            {[...match.board].map((mark, cell) => (
              <button type="button" key={cell} className="duel-cell" disabled={!canMove || mark !== "."}
                aria-label={t("duel.cell") + " " + (cell + 1) + (mark === "." ? "" : " · " + mark)}
                onClick={() => act({ cell, revision: [...match.board].filter((value) => value !== ".").length })}>
                {mark === "." ? "" : mark}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
