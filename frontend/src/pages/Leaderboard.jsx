import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import { MemberAvatar, TitleBadge } from "../components/MemberBadge";
import Dropdown from "../components/Dropdown";
import PageIntro from "../components/PageIntro";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";

export default function Leaderboard() {
  const { t } = useI18n();
  const { user, loading } = useAuth();
  const [params, setParams] = useSearchParams();
  const [categories, setCategories] = useState([]);
  const [board, setBoard] = useState(null);
  const [search, setSearch] = useState("");
  const category = params.get("category") || "all";
  const username = user?.username;

  useEffect(() => {
    let active = true;
    api("/skills/", { auth: false })
      .then((items) => { if (active) setCategories(items); })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!username) return;
    let active = true;
    const query = category === "all" ? "" : "?category=" + encodeURIComponent(category);
    api("/leaderboard/" + query)
      .then((items) => { if (active) setBoard({ category, username, items }); })
      .catch(() => { if (active) setBoard({ category, username, error: true }); });
    return () => { active = false; };
  }, [category, username]);

  const current = board?.category === category && board?.username === username ? board : null;
  const items = current?.items || [];
  const rows = items.map((item, index) => ({ ...item, place: index + 1 }));
  const own = rows.find((item) => item.username === username);
  const term = search.trim().toLocaleLowerCase();
  const filtered = rows.filter((item) => item.username.toLocaleLowerCase().includes(term));
  const profileLink = (name) => "/profiles/" + encodeURIComponent(name);

  function selectCategory(value) {
    setParams(value === "all" ? {} : { category: value });
    setSearch("");
  }

  return (
    <section className="mx-auto max-w-6xl space-y-6">
      <PageIntro title={t("rank.title")} description={t("rank.description")} tone="gold" icon="leaderboard" />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="choice-pills">
          <button type="button" className="choice-pill" aria-pressed={category === "all"} onClick={() => selectCategory("all")}>{t("rank.all")}</button>
          <Dropdown label={t("quiz.category")} value={category} onChange={selectCategory}
            options={[{ value: "all", label: t("rank.all") }, ...categories.map((item) => ({ value: item.slug, label: item.name }))]}
            className="select-inline" />
        </div>
        {own && <p className="rounded-xl border border-teal-400/50 px-3 py-2 text-sm"><strong>{t("rank.mine")}</strong> #{own.place} · {own.xp} XP</p>}
      </div>

      {current?.error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{t("rank.error")}</p>}
      {!loading && !user && <Link to="/login" className="text-sm font-semibold underline">{t("rank.signIn")}</Link>}
      {(loading || (user && !current)) && <p role="status" className="text-sm">{t("common.loading")}</p>}
      {current?.items?.length === 0 && <p>{t("rank.empty")}</p>}

      {rows.length > 0 && (
        <>
          <div className="rank-podium">
            {rows.slice(0, 3).map((item) => (
              <Link key={item.id} to={profileLink(item.username)} className={"rank-spot rank-spot-" + item.place}>
                <span className="rank-position" data-place={item.place}>{item.place}</span>
                <MemberAvatar member={item} className="size-12" />
                <div className="min-w-0">
                  <p className="truncate font-bold">{item.username}</p>
                  <TitleBadge title={item.title} />
                </div>
                <strong className="rank-score">{item.xp} XP</strong>
              </Link>
            ))}
          </div>
          <div className="rank-board">
            <div className="flex items-center justify-between gap-3 p-4">
              <h2 className="font-bold">{t("rank.participants")}</h2>
              <input type="search" value={search} onChange={(event) => setSearch(event.target.value)}
                aria-label={t("rank.search")} placeholder={t("rank.search")}
                className="w-full max-w-52 rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700" />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-96 text-left text-sm">
                <thead><tr>
                  <th scope="col">{t("rank.place")}</th><th scope="col">{t("rank.member")}</th>
                  <th scope="col">{t("rank.memberTitle")}</th><th scope="col" className="text-right">XP</th>
                </tr></thead>
                <tbody>
                  {filtered.map((item) => (
                    <tr key={item.id} className={item.username === username ? "rank-own" : undefined}>
                      <td><span className="rank-position">{item.place}</span></td>
                      <td><Link to={profileLink(item.username)} className="inline-flex items-center gap-2 font-semibold hover:underline">
                        <MemberAvatar member={item} className="size-8" /> {item.username}
                      </Link></td>
                      <td>{item.title ? <TitleBadge title={item.title} /> : <span aria-hidden="true">—</span>}</td>
                      <td className="text-right font-semibold tabular-nums">{item.xp}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!filtered.length && <p className="p-4 text-sm">{t("rank.noSearch")}</p>}
          </div>
        </>
      )}
    </section>
  );
}
