import {PlanAdmin} from "./PlanTools";
import Operations, {Activity} from "./Operations";
import HealthPanel from "./HealthPanel";
import PersonalRoute from "./PersonalRoute";
import Lumi from "./Lumi";
import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import { MemberAvatar, TitleBadge } from "../components/MemberBadge";
import PageIntro from "../components/PageIntro";
import { PresenceLabel } from "../components/LiveChat";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";

const statCard = "stats-card rounded-2xl border border-slate-200 p-4 dark:border-slate-800";
const periods = ["7", "30", "all"];
const schoolSubjects = ["algebra", "physics", "chemistry"];

function useStatistics(path, account) {
  const [loaded, setLoaded] = useState(null);
  const key = account + ":" + path;
  useEffect(() => {
    if (!path || !account) return;
    let active = true;
    api(path)
      .then((data) => { if (active) setLoaded({ key, data }); })
      .catch(() => { if (active) setLoaded({ key, error: true }); });
    return () => { active = false; };
  }, [key, path, account]);
  return loaded?.key === key ? loaded : null;
}

function subjectName(subject, t) {
  if (schoolSubjects.includes(subject.slug)) return t("study." + subject.slug);
  return subject.name || subject.slug;
}

function Metrics({ values }) {
  const { t } = useI18n();
  return (
    <dl className="stats-metrics">
      {values.map(([label, value]) => (
        <div key={label} className={statCard}>
          <dt className="text-xs font-semibold text-slate-600 dark:text-slate-300">{t(label)}</dt>
          <dd className="text-2xl font-bold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Summary({ data, privateLinks = false }) {
  const { t, lang } = useI18n();
  const date = new Intl.DateTimeFormat(lang, { dateStyle: "medium" });
  const { member, totals, subjects, results, titles } = data;
  const achievements = titles.filter((title) => title.source === "achievement");
  const cases = titles.filter((title) => title.source === "case");

  function titleGroup(items, label, path) {
    return (
      <section className={statCard + " space-y-3"}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">{t(label)}</h3>
          {privateLinks && <Link to={path} className="text-sm underline">{t("stats.open")}</Link>}
        </div>
        {items.length ? (
          <ul className="flex flex-wrap gap-2">
            {items.map((item) => <li key={item.code}><TitleBadge title={item} /></li>)}
          </ul>
        ) : <p className="text-sm">{t("stats.none")}</p>}
      </section>
    );
  }

  return (
    <section className="space-y-5">
      <header className="member-hero">
        <MemberAvatar member={member} className="size-16 text-xl" />
        <div className="min-w-0">
          <h2 className="break-words text-xl font-bold">{member.username}</h2>
          <div className="flex flex-wrap gap-1"><TitleBadge title={member.title} /><TitleBadge title={member.badge} /></div>
          {member.last_activity && <p className="mt-1 text-sm">{t("stats.last")} {date.format(new Date(member.last_activity))}</p>}
        </div>
      </header>
      <Metrics values={[
        ["publicProfile.balance", member.xp], ["stats.quizRuns", totals.quiz_runs],
        ["stats.quizCorrect", totals.quiz_correct + " / " + totals.quiz_questions],
        ["stats.reviews", totals.study_reviews], ["stats.written", totals.written_reviews],
        ["stats.trainings", totals.trainings], ["mistakes.fixed", totals.fixed], ["mistakes.open", totals.open],
      ]} />
      <div className="grid items-start gap-3 lg:grid-cols-2">
        {titleGroup(achievements, "achievement.completed", "/achievements")}
        {titleGroup(cases, "cases.collection", "/title-cases")}
      </div>
      <section className={statCard + " space-y-3"}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">{t("publicProfile.subjects")}</h3>
          {privateLinks && <Link to="/my-work/progress" className="text-sm underline">{t("progress.title")}</Link>}
        </div>
        {subjects.length ? (
          <div className="overflow-x-auto">
            <table className="stats-table w-full min-w-[32rem] text-left text-sm">
              <thead><tr>
                <th scope="col">{t("quiz.category")}</th><th scope="col">XP</th>
                <th scope="col">{t("stats.quizRuns")}</th><th scope="col">{t("stats.reviews")}</th>
                <th scope="col">{t("mistakes.fixed")}</th><th scope="col">{t("mistakes.open")}</th>
              </tr></thead>
              <tbody>
                {subjects.map((subject) => (
                  <tr key={subject.slug}>
                    <th scope="row">{subjectName(subject, t)}</th>
                    <td>{subject.xp}</td><td>{subject.quizzes}</td><td>{subject.reviews}</td><td>{subject.fixed}</td><td>{subject.open}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="text-sm">{t("stats.none")}</p>}
      </section>
      <section className={statCard + " space-y-3"}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold">{t("stats.recent")}</h3>
          {privateLinks && <Link to="/my-work" className="text-sm underline">{t("nav.my-work")}</Link>}
        </div>
        {results.length ? (
          <ul className="stats-results">
            {results.map((result) => {
              const subject = subjects.find((item) => item.slug === result.subject);
              const path = result.kind === "training" ? "/my-work/training/" + result.id
                : result.kind === "study" ? "/my-work/" + result.id
                : result.kind === "written" ? "/challenges?mode=written" : "/challenges";
              const label = subject ? subjectName(subject, t) : t("stats.kind." + result.kind);
              return (
                <li key={result.kind + ":" + result.id} className="flex flex-wrap items-baseline justify-between gap-2 py-2 text-sm">
                  <div>
                    {privateLinks ? <Link to={path} className="font-semibold underline">{label}</Link> : <strong>{label}</strong>}
                    {subject && <small className="ml-2 text-slate-600 dark:text-slate-300">{t("stats.kind." + result.kind)}</small>}
                  </div>
                  <span className="tabular-nums">
                    {result.total !== undefined ? result.score + " / " + result.total
                      : result.score ?? (result.verdict ? t("study.verdict." + result.verdict) : "—")}
                  </span>
                  <time dateTime={result.date} className="text-xs text-slate-600 dark:text-slate-300">{date.format(new Date(result.date))}</time>
                </li>
              );
            })}
          </ul>
        ) : <p className="text-sm">{t("stats.none")}</p>}
      </section>
    </section>
  );
}

function Status({ response }) {
  const { t } = useI18n();
  if (!response) return <p role="status">{t("common.loading")}</p>;
  return response.error ? <p role="alert">{t("stats.error")}</p> : null;
}

export default function Statistics() {
  const { user, loading } = useAuth();
  const { t } = useI18n();
  const personal = useStatistics("/statistics/me/", user?.username);
  if (loading) return <p role="status">{t("common.loading")}</p>;
  if (!user) return <Navigate to="/login" replace />;
  const totals=personal?.data?.totals;
  const accuracy=totals?.quiz_questions?Math.round(totals.quiz_correct*100/totals.quiz_questions):null;
  return (
    <div className="space-y-5 ds-insights">
      <header className="ds-report">
        <div><h1>{t("nav.statistics")}</h1><p>{t("stats.personalIntro")}</p>
          <Link to={totals?.open?"/my-work/mistakes":"/challenges"}>{t(totals?.open?"mobile.mistakes":"home.practice")} →</Link>
        </div>
        {accuracy!==null&&<div className="ds-score"><strong style={{"--score":accuracy+"%"}}>{accuracy}%</strong>
          <small>{t("stats.quizCorrect")} · {totals.quiz_correct} / {totals.quiz_questions}</small></div>}
      </header>
      <Status response={personal} />
      <PersonalRoute key={user.username}/>
      {personal?.data?.weekly && <Weekly data={personal.data} />}
      {personal?.data && <Summary data={personal.data} privateLinks />}
    </div>
  );
}

function UserDirectory({ account, selected, onSelect }) {
  const { t, lang } = useI18n();
  const [page, setPage] = useState(1);
  const response = useStatistics("/statistics/admin/users/directory/?page=" + page, account);
  const directory = response?.data;

  return <section className={statCard + " space-y-3"} aria-labelledby="stats-user-directory">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="stats-user-directory" className="font-semibold">{t("stats.directory")}</h2>
      {directory && <span className="text-sm tabular-nums">{t("stats.users")} · {directory.count}</span>}
    </div>
    <Status response={response} />
    {directory && (directory.results.length ? (
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {directory.results.map(({ id, username, online, last_seen_at }) => (
          <li key={id} className="min-w-0">
            <button type="button" className="desk-format w-full text-start" aria-pressed={selected === id}
              aria-controls="stats-selected-user" onClick={() => onSelect(id)}>
              <span className="min-w-0 break-words">
                <strong className="block">{username}</strong>
                <small className="block text-xs"><PresenceLabel online={online} lastSeen={last_seen_at} lang={lang} /></small>
              </span><span aria-hidden="true">→</span>
            </button>
          </li>
        ))}
      </ul>
    ) : <p className="text-sm">{t("stats.none")}</p>)}
    {(page > 1 || directory?.next) && <nav className="choice-pills" aria-label={t("stats.directory")}>
      <button type="button" className="choice-pill" disabled={page === 1 || !response}
        onClick={() => setPage(page - 1)}>{t("stats.directoryPrevious")}</button>
      <span className="self-center px-2 text-sm tabular-nums" aria-live="polite">{page}</span>
      <button type="button" className="choice-pill" disabled={!directory?.next}
        onClick={() => setPage(page + 1)}>{t("stats.directoryNext")}</button>
    </nav>}
  </section>;
}

export function AdminStatistics() {
  const { user, loading } = useAuth();
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [selected, setSelected] = useState(null);
  const [fromDirectory, setFromDirectory] = useState(false);
  const details = useRef(null);
  const account = user?.is_staff ? user.username : "";
  const filter = params.get("period");
  const period = periods.includes(filter) ? filter : "7";
  const site = useStatistics("/statistics/admin/?period=" + period, account);
  const matches = useStatistics(submitted && "/statistics/admin/users/?q=" + encodeURIComponent(submitted), account);
  const learner = useStatistics(selected && "/statistics/admin/users/" + selected + "/", account);

  useEffect(() => {
    if (fromDirectory && selected) details.current?.focus();
  }, [fromDirectory, selected]);

  if (loading) return <p role="status">{t("common.loading")}</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (!user.is_staff) return <p role="alert">{t("stats.forbidden")}</p>;

  function search(event) {
    event.preventDefault();
    setSubmitted(query.trim());
    setSelected(null);
  }

  const totals = site?.data?.totals;
  const subjects = site?.data?.subjects || [];
  return (
    <div className="space-y-5">
      <PageIntro title={t("nav.admin-statistics")} description={t("stats.adminIntro")} tone="blue" icon="progress">
        <a className="jump-directory" href="#stats-user-directory">{t("stats.directory")} ↓</a>
      </PageIntro>
      <HealthPanel/>
      <Operations/>
      <PlanAdmin/>
      <Link to="/question-reports" className="choice-pill inline-flex">Банк вопросов и обращения</Link>
      <div className="choice-pills" role="group" aria-label={t("stats.period")}>
        {periods.map((value) => (
          <button key={value} type="button" className="choice-pill" aria-pressed={value === period}
            onClick={() => setParams({ period: value })}>{t("stats.period." + value)}</button>
        ))}
      </div>
      <Status response={site} />
      <Activity rows={site?.data?.activity}/>
      {totals && <Metrics values={[
        ["stats.users", totals.users], ["stats.registrations", totals.registrations], ["stats.active", totals.active],
        ["stats.quizRuns", totals.quiz_runs], ["stats.reviews", totals.study_reviews],
        ["stats.written", totals.written_reviews], ["stats.trainings", totals.trainings],
      ]} />}
      {site?.data && (
        <section className={statCard + " space-y-3"}>
          <h2 className="font-semibold">{t("stats.popular")}</h2>
          {subjects.length ? <ul className="grid gap-3 sm:grid-cols-2">
            {subjects.map((item) => (
              <li key={item.slug} className="space-y-1">
                <p className="flex justify-between gap-2 text-sm"><span>{subjectName(item, t)}</span><strong>{item.count}</strong></p>
                <progress value={item.count} max={subjects[0].count} aria-label={subjectName(item, t)}
                  className="stats-progress block h-1.5 w-full" />
              </li>
            ))}
          </ul> : <p className="text-sm">{t("stats.none")}</p>}
        </section>
      )}
      <section className={statCard + " space-y-3"}>
        <h2 className="font-semibold">{t("stats.find")}</h2>
        <form onSubmit={search} className="flex flex-wrap gap-2">
          <input type="search" aria-label={t("stats.username")} placeholder={t("stats.username")} maxLength={150}
            value={query} onChange={(event) => setQuery(event.target.value)}
            className="min-w-0 grow rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700" />
          <button className="gradient-btn rounded-xl px-4 py-2 text-sm" type="submit">{t("stats.search")}</button>
        </form>
        {submitted && <Status response={matches} />}
        {matches?.data && (matches.data.length ? (
          <ul className="flex flex-wrap gap-2">
            {matches.data.map((item) => (
              <li key={item.id}><button type="button" className="choice-pill" aria-pressed={item.id === selected}
                onClick={() => { setFromDirectory(false); setSelected(item.id); }}>{item.username}</button></li>
            ))}
          </ul>
        ) : <p className="text-sm">{t("stats.noMatch")}</p>)}
      </section>
      <div id="stats-selected-user" ref={details} tabIndex={-1} hidden={!selected}>
        {selected && <Status response={learner} />}
        {learner?.data && <Summary data={learner.data} />}
      </div>
      <UserDirectory key={account} account={account} selected={selected} onSelect={(id) => {
        if (selected === id) { details.current?.focus(); return; }
        setFromDirectory(true);
        setSelected(id);
      }} />
    </div>
  );
}

function weekTotals(days) {
  const sum = key => days.reduce((n,day)=>n+day[key],0);
  const questions=sum("questions"), correct=sum("correct");
  return {questions,correct,runs:sum("runs"),active:days.filter(d=>d.runs).length,
    accuracy:questions?Math.round(correct*100/questions):null};
}

function Weekly({data}){
  const [selected,pick]=useState(6);
  const {t}=useI18n();
  const {days,subjects}=data.weekly;
  const current=days.slice(7), previous=weekTotals(days.slice(0,7)), now=weekTotals(current);
  const chosen=current[selected];
  const peak=Math.max(1,...current.map(day=>day.questions));
  const label=date=>date.slice(5).split("-").reverse().join(".");
  const ranked=subjects.map(row=>({...row,name:subjectName(data.subjects.find(item=>item.slug===row.slug)||row,t)}))
    .sort((a,b)=>a.correct/a.questions-b.correct/b.questions||b.questions-a.questions);
  const focus=ranked[0];
  const diff=now.accuracy!==null&&previous.accuracy!==null?now.accuracy-previous.accuracy:null;
  const message=!focus?"Начни с короткого теста. После него я покажу, что стоит повторить.":
    focus.correct===focus.questions?"За семь дней все ответы верные! Выбери новую тему или попробуй экзамен.":
    "Повторим предмет «"+focus.name+"»? Верных ответов "+focus.correct+" из "+focus.questions+". Разбери одну ошибку и пройди ещё один тест.";
  return <section className={statCard+" space-y-4"} aria-label="Недельный отчёт">
    <h2 className="text-xl font-bold">Тесты за семь дней · {label(current[0].date)} — {label(current[6].date)}</h2>
    <p className="text-sm">Сохранённые тесты из «Заданий» · время Душанбе</p>
    <div className="rounded-2xl p-4" style={{background:"linear-gradient(130deg,#111b35,#332651)",color:"#f4f3ff"}}>
      <strong className="text-2xl">{now.accuracy===null?"Нет ответов":now.accuracy+"% верно"}</strong>
      <p>Тестов · {now.runs}　Дней с занятиями · {now.active}/7</p>
      <div className="my-4 grid grid-cols-7 gap-1 text-center text-xs">
        {current.map((day,i)=><button type="button" aria-pressed={selected===i} onClick={()=>pick(i)} key={day.date} className="min-w-0" aria-label={day.date+" · верно "+day.correct+" из "+day.questions}>
          <span style={{height:80,display:"flex",alignItems:"end",justifyContent:"center"}}>
            <span style={{height:Math.max(2,80*day.questions/peak),width:"65%",borderRadius:5,overflow:"hidden",background:day.questions?"#ffa987":"#686586",display:"flex",alignItems:"end"}}>
              <span style={{width:"100%",height:day.questions?100*day.correct/day.questions+"%":0,background:"#74e6d5"}}/>
            </span>
          </span>
          <span className="mt-1">{day.questions?day.correct+"/"+day.questions:"—"}</span>
          <time dateTime={day.date}>{label(day.date)}</time>
        </button>)}
      </div>
      <p aria-live="polite" className="day74">{label(chosen.date)} · {chosen.questions?Math.round(100*chosen.correct/chosen.questions)+"% верно · ошибок "+(chosen.questions-chosen.correct):"Нет ответов"}</p>
      <p className="text-sm"><span style={{color:"#74e6d5"}}>● Верно</span>　<span style={{color:"#ffa987"}}>● Ошибки</span> · верно / всего</p>
      <p className="mt-3 text-sm">Предыдущие семь дней · {label(days[0].date)} — {label(days[6].date)} · {previous.questions?previous.correct+"/"+previous.questions+" ("+previous.accuracy+"%)":"нет ответов"}</p>
      <p>{diff===null?"Для сравнения нужны ответы в обоих периодах.":diff===0?"Точность не изменилась.":"Изменение точности "+(diff>0?"+":"")+diff+" п. п."}</p>
    </div>
    <Lumi message={message} mood={!focus?"idle":focus.correct===focus.questions?"win":"think"}/>
    {focus?<ul className="grid gap-2">{ranked.map(row=><li key={row.slug}>
      <Link className="choice-pill flex flex-wrap justify-between gap-2" to={"/challenges?subject="+encodeURIComponent(row.slug)}>
        <strong>{row.name}</strong><span>{row.correct} / {row.questions} · К тестам →</span>
      </Link></li>)}</ul>:<Link className="choice-pill" to="/challenges">Выбрать тест →</Link>}
  </section>;
}
