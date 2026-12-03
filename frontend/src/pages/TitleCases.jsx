import { useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, NavLink } from "react-router-dom";
import { api } from "../api/client";
import { CaseReel, CaseReveal } from "../components/CaseReel";
import { TitleBadge } from "../components/MemberBadge";
import PageIntro from "../components/PageIntro";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";

const tiers = ["all", "common", "rare", "legendary"];

export default function TitleCases({ icons = false }) {
  const endpoint = icons ? "/badge-cases/" : "/title-cases/";
  const activeEndpoint = icons ? "/badges/active/" : "/titles/active/";
  const activeKey = icons ? "badge" : "title";
  const { user, setUser, loading } = useAuth();
  const { t, lang } = useI18n();
  const [loaded, setLoaded] = useState(null);
  const [busy, setBusy] = useState(false);
  const [roll, setRoll] = useState(null);
  const [revealed, setRevealed] = useState(false);
  const [error, setError] = useState("");
  const [tier, setTier] = useState("all");
  const requestId = useRef(null);
  const username = user?.username;

  useEffect(() => {
    if (!username) return;
    let active = true;
    api(endpoint)
      .then((data) => {
        if (!active) return;
        setLoaded({ username, data });
        setUser((member) => member?.username === username ? { ...member, xp: data.xp, [activeKey]: data.active } : member);
      })
      .catch(() => { if (active) setLoaded({ username, error: true }); });
    return () => { active = false; };
  }, [username, setUser, endpoint, activeKey]);

  const current = loaded?.username === username ? loaded : null;
  const data = current?.data;
  const remaining = data?.catalog.filter((title) => !title.owned) || [];
  const visibleTitles = data?.catalog.filter((title) => tier === "all" || title.tier === tier) || [];
  const locale = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });

  const reveal = useCallback(() => {
    setRevealed(true);
    setBusy(false);
  }, []);

  function save(data) {
    setLoaded({ username, data });
    setUser((member) => member?.username === username ? { ...member, xp: data.xp, [activeKey]: data.active } : member);
  }

  async function openCase() {
    if (busy || !remaining.length || data.points < data.cost) return;
    setBusy(true);
    setError("");
    setRevealed(false);
    requestId.current ||= crypto.randomUUID();
    const offset = Number.parseInt(requestId.current.slice(-6), 16) % data.catalog.length;
    const pool = [...data.catalog.slice(offset), ...data.catalog.slice(0, offset)];
    setRoll({ pool, prize: null });
    try {
      const response = await api(endpoint, { method: "POST", body: { request_id: requestId.current } });
      requestId.current = null;
      setRoll({ pool, prize: response.prize, duplicate: response.duplicate });
      save(response);
    } catch (failure) {
      if (failure.status === 409) {
        requestId.current = null;
        api(endpoint).then(save).catch(() => {});
      }
      setRoll(null);
      setError(failure.data?.code === "case_insufficient_points" ? "cases.notEnough" : "cases.error");
      setBusy(false);
    }
  }

  async function wear(code) {
    setBusy(true);
    setError("");
    try {
      save(await api(activeEndpoint, { method: "POST", body: { code } }));
    } catch {
      setError("cases.error");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <p role="status">{t("common.loading")}</p>;
  if (!user) return <Navigate to="/login" replace />;

  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <PageIntro title={t(icons ? "badges.title" : "cases.title")}
        description={t(icons ? "badges.subtitle" : "cases.subtitle")} tone={icons ? "blue" : "gold"} />
      <nav aria-label={t("badges.navigation")} className="choice-pills">
        <NavLink className="choice-pill inline-flex items-center" to="/title-cases" aria-pressed={!icons}>{t("cases.title")}</NavLink>
        <NavLink className="choice-pill inline-flex items-center" to="/badge-cases" aria-pressed={icons}>{t("badges.title")}</NavLink>
      </nav>
      {!current && <p role="status">{t("common.loading")}</p>}
      {(current?.error || error) && <p role="alert">{t(error || "cases.error")}</p>}
      {data && (
        <>
          <div className="case-panel">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p>{t("cases.balance")} <strong className="tabular-nums">{data.points} XP</strong></p>
              <p className="text-sm">{t("cases.price")} <strong>{data.cost} XP</strong></p>
            </div>
            <CaseReel available={data.catalog} roll={roll} onReveal={reveal} />
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" disabled={busy || !remaining.length || data.points < data.cost}
                onClick={openCase} className="gradient-btn rounded-xl px-4 py-2 disabled:opacity-50">
                {t(busy && roll && !revealed ? "cases.spinning" : "cases.open")}
              </button>
              {!remaining.length && <p>{t("cases.complete")}</p>}
              {remaining.length > 0 && data.points < data.cost && <p className="text-sm">{t("cases.notEnough")}</p>}
            </div>
            {revealed && roll?.prize && (roll.duplicate ? (
              <p role="status" className="rounded-xl border border-slate-200 px-4 py-3 text-sm dark:border-slate-800">
                {t("cases.duplicate")}
              </p>
            ) : <CaseReveal title={roll.prize} />)}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-baseline gap-2 text-xl font-bold">
              {t(icons ? "badges.collection" : "cases.collection")}
              <span className="text-sm tabular-nums text-slate-600 dark:text-slate-300">{data.catalog.length - remaining.length}/{data.catalog.length}</span>
            </h2>
            {data.active && <button type="button" onClick={() => wear("")} disabled={busy} className="choice-pill">{t(icons ? "badges.clear" : "cases.clear")}</button>}
          </div>
          <div className="choice-pills" role="group" aria-label={t("cases.filter")}>
            {tiers.map((value) => (
              <button key={value} type="button" className="choice-pill" aria-pressed={tier === value} onClick={() => setTier(value)}>
                {t("cases.filter." + value)}
              </button>
            ))}
          </div>
          <ul className="case-collection grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visibleTitles.map((title) => (
              <li key={title.code} className={"case-collection-card case-collection-" + title.tier}>
                <TitleBadge title={title} />
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs tabular-nums">{locale.format(title.chance)}%</span>
                  {title.owned && (
                    <button type="button" className="choice-pill" disabled={busy || data.active?.code === title.code} onClick={() => wear(title.code)}>
                      {t(data.active?.code === title.code ? "cases.active" : "cases.wear")}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <Link to="/leaderboard" className="text-sm underline">{t("rank.title")}</Link>
        </>
      )}
    </section>
  );
}
