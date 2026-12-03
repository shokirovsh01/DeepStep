import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import PageIntro from "../components/PageIntro";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";
import "./studyJournal.css";

const measures = ["quizzes", "practices", "works", "cards"];
const sum = (day) => measures.reduce((total, key) => total + day[key], 0);
const tile = "stats-card rounded-xl p-4";
const button = "gradient-btn w-fit rounded-lg px-4 py-2";

export default function StudyJournal() {
  const { user, loading } = useAuth();
  const { t } = useI18n();
  return <section className="mx-auto max-w-5xl space-y-5">
    <PageIntro title={t("nav.study-journal")} description={t("journal.intro")} tone="blue" />
    {loading ? <p role="status">{t("common.loading")}</p> : !user
      ? <Link className="choice-pill" to="/login" state={{ next: "/study-journal" }}>{t("nav.login")}</Link>
      : <Journal key={user.username} />}
    <FocusTimer key={user?.username || ""} username={user?.username} />
  </section>;
}

function Journal() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [state, setState] = useState({});
  const [selected, setSelected] = useState(null);
  const [version, setVersion] = useState(0);
  const [starting, setStarting] = useState(false);
  const [sprintError, setSprintError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    api("/practice/journal/", { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setState({ data }); })
      .catch(() => { if (!controller.signal.aborted) setState({ error: true }); });
    return () => controller.abort();
  }, [version]);

  async function start() {
    setStarting(true);
    setSprintError(false);
    try {
      const result = await api("/practice/sprint/", { method: "POST" });
      navigate("/practice/" + result.id);
    } catch { setSprintError(true); }
    finally { setStarting(false); }
  }

  const { data, error } = state;
  const date = new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeZone: "UTC" });
  const dateLabel = (value) => date.format(new Date(value + "T00:00:00Z"));
  const sprintDate = new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeZone: "Asia/Yekaterinburg" });
  const chosen = data && (data.days.find((item) => item.date === selected) || data.days.at(-1));
  const unfinished = data?.sprints.some((item) => !item.finished);
  return <>
    <div className={tile + " space-y-3"}>
      <h2 className="text-xl font-bold">{t("journal.sprint")}</h2>
      <p>{t("journal.sprintHint")}</p>
      <button className={button} type="button" onClick={start} disabled={starting}>
        {t(starting ? "common.loading" : unfinished ? "journal.resume" : "journal.start")}
      </button>
      {sprintError && <p role="alert">{t("practice.error")}</p>}
    </div>
    {error && <div role="alert" className={tile + " space-y-3"}>
      <p>{t("practice.error")}</p><button type="button" className="choice-pill" onClick={() => { setState({}); setVersion(version + 1); }}>{t("journal.reload")}</button>
    </div>}
    {!data && !error && <p role="status">{t("common.loading")}</p>}
    {data && <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <div className={tile}><strong className="block text-2xl">{data.days.filter(sum).length}</strong>{t("journal.active")}</div>
        <div className={tile}><strong className="block text-2xl">{data.streak}{data.streak === data.days.length ? "+" : ""}</strong>{t("journal.streak")}</div>
        <Link className={tile + " underline"} to="/review-cards"><strong className="block text-2xl">{data.due}</strong>{t("journal.due")}</Link>
      </div>
      <section className={tile + " space-y-4"}>
        <h2 className="text-xl font-bold">{t("journal.calendar")}</h2>
        <div className="journal-calendar">
          {data.days.map((day) => <button key={day.date} type="button" data-level={Math.min(sum(day), 4)}
            className="journal-day" aria-label={dateLabel(day.date) + " · " + sum(day) + " " + t("journal.events")}
            aria-pressed={chosen.date === day.date} onClick={() => setSelected(day.date)}>
            {Number(day.date.slice(-2))}
          </button>)}
        </div>
        <div className="space-y-2" aria-live="polite">
          <h3 className="font-semibold">{dateLabel(chosen.date)}</h3>
          {sum(chosen) ? <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {measures.map((key) => <div key={key} className="rounded-lg border border-slate-300 p-2 dark:border-slate-700">
              <dt className="text-sm">{t("journal." + key)}</dt><dd className="font-semibold">{chosen[key]}</dd>
            </div>)}
          </dl> : <p>{t("journal.empty")}</p>}
        </div>
      </section>
      {!!data.sprints.length && <section className={tile + " space-y-2"}>
        <h2 className="text-xl font-bold">{t("journal.recent")}</h2>
        <ul>{data.sprints.map((item) => <li key={item.id}><Link className="desk-format" to={"/practice/" + item.id}>
          <span>{sprintDate.format(new Date(item.created_at))}</span><strong>{t(item.finished ? "journal.result" : "journal.resume")}</strong>
        </Link></li>)}</ul>
      </section>}
    </>}
  </>;
}

const presets = [15, 25, 45];
const idle = { minutes: 25, end: null, remaining: 25 * 60 };

function loadFocus(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (presets.includes(saved?.minutes) && Number.isInteger(saved.remaining) && saved.remaining >= 0 &&
        (saved.end === null || Number.isFinite(saved.end))) return saved;
  } catch { /* Timer can run without storage. */ }
  return idle;
}

function FocusTimer({ username }) {
  const { t } = useI18n();
  const key = "deepstep-focus:" + (username || "guest");
  const [timer, setTimer] = useState(() => loadFocus(key));
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(timer)); } catch { /* Timer is still usable. */ }
  }, [key, timer]);

  useEffect(() => {
    if (timer.end === null) return;
    const tick = () => {
      const current = Date.now();
      setNow(current);
      if (current >= timer.end) setTimer((value) => ({ ...value, end: null, remaining: 0 }));
    };
    const interval = setInterval(tick, 250);
    return () => clearInterval(interval);
  }, [timer.end]);

  const running = timer.end !== null;
  const remaining = running ? Math.max(Math.ceil((timer.end - now) / 1000), 0) : timer.remaining;
  const display = String(Math.floor(remaining / 60)).padStart(2, "0") + ":" + String(remaining % 60).padStart(2, "0");
  function toggle() {
    const current = Date.now();
    setNow(current);
    setTimer((value) => value.end !== null
      ? { ...value, end: null, remaining: Math.max(Math.ceil((value.end - current) / 1000), 0) }
      : { ...value, end: current + (value.remaining || value.minutes * 60) * 1000 });
  }
  function reset(minutes) { setTimer({ minutes, end: null, remaining: minutes * 60 }); }
  return <section className={tile + " space-y-3"}>
    <h2 className="text-xl font-bold">{t("journal.focus")}</h2>
    <p>{t("journal.focusHint")}</p>
    <div className="choice-pills">
      {presets.map((minutes) => <button key={minutes} type="button" className="choice-pill" aria-pressed={timer.minutes === minutes}
        disabled={running} onClick={() => reset(minutes)}>{minutes} {t("journal.minutes")}</button>)}
    </div>
    <p role="timer" className="text-3xl font-bold tabular-nums">{display}</p>
    {remaining === 0 && <p role="status">{t("journal.done")}</p>}
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={button} onClick={toggle}>{t(running ? "journal.pause" : "journal.go")}</button>
      <button type="button" className="choice-pill" onClick={() => reset(timer.minutes)}>{t("journal.reset")}</button>
    </div>
  </section>;
}
