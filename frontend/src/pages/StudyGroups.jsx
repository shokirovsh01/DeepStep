import GroupCourses from "./GroupCourses";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api/client";
import Dropdown from "../components/Dropdown";
import PageIntro from "../components/PageIntro";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";

const base = "/practice/groups/";

export default function StudyGroups() {
  const { user, loading } = useAuth();
  const { t } = useI18n();
  const { groupId } = useParams();
  if (loading) return <p role="status">{t("common.loading")}</p>;
  if (!user) return <Link to="/login" state={{ next: groupId ? "/groups/" + groupId : "/groups" }}
    className="choice-pill">{t("nav.login")}</Link>;
  return groupId ? <Group key={user.username + groupId} id={groupId} /> : <Groups key={user.username} />;
}

function Groups() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [list, setList] = useState(null);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    api(base).then((data) => { if (active) setList(data); }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, []);

  async function create(event) {
    event.preventDefault();
    setBusy(true);
    setError(false);
    try {
      const group = await api(base, { method: "POST", body: { title } });
      navigate("/groups/" + group.id);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4">
      <PageIntro title={t("nav.groups")} description={t("groups.intro")} />
      <Link className="choice-pill inline-flex" to="/school">{t("nav.school")} →</Link>
      <form onSubmit={create} className="flex max-w-lg flex-wrap gap-2">
        <input required maxLength={120} value={title} aria-label={t("groups.name")} placeholder={t("groups.name")}
          onChange={(event) => setTitle(event.target.value)} className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2 dark:border-slate-700" />
        <button type="submit" className="gradient-btn rounded-lg px-3 py-2" disabled={busy}>{t("groups.create")}</button>
      </form>
      {error && <p role="alert">{t("practice.error")}</p>}
      {!list && !error && <p role="status">{t("common.loading")}</p>}
      {list?.length === 0 && <p>{t("groups.empty")}</p>}
      <ul className="grid max-w-2xl gap-2">
        {list?.map((group) => (
          <li key={group.id}><Link className="desk-format" to={"/groups/" + group.id}>{group.title} <span>→</span></Link></li>
        ))}
      </ul>
    </section>
  );
}

function Group({ id }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [deadline, setDeadline] = useState("");
  const [group, setGroup] = useState(null);
  const [quizzes, setQuizzes] = useState([]);
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(false);
  const url = base + id + "/";
  const invite = window.location.origin + "/groups/" + id;

  useEffect(() => {
    let active = true;
    api(url).then((data) => { if (active) setGroup(data); }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [url]);

  useEffect(() => {
    if (!group?.owner) return;
    let active = true;
    api("/practice/?kind=shared").then((data) => {
      if (active) { setQuizzes(data); setSelected(data[0]?.id || ""); }
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [group?.owner]);

  async function change(assign) {
    setBusy(true);
    setError(false);
    try {
      await api(url + (assign ? "assign/" : ""), { method: "POST", body: assign ? { practice_id: selected, deadline: deadline ? new Date(deadline).toISOString() : null } : undefined });
      setGroup(await api(url));
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  async function startLive(practiceId, teams = false) {
    setBusy(true); setError(false);
    try {
      const room = await api("/practice/live/", { method: "POST", body: { group_id: id, practice_id: practiceId, teams } });
      navigate("/live-quiz/" + room.code);
    } catch { setError(true); }
    finally { setBusy(false); }
  }

  return (
    <section className="space-y-4">
      <Link to="/groups" className="choice-pill inline-flex">← {t("nav.groups")}</Link>
      {error && <p role="alert">{t("practice.error")}</p>}
      {!group && !error && <p role="status">{t("common.loading")}</p>}
      {group && <>
        <PageIntro title={group.title} description={group.owner_name} />
        {!group.joined && (
          <button type="button" className="gradient-btn rounded-lg px-3 py-2" disabled={busy} onClick={() => change(false)}>
            {t("groups.join")}
          </button>
        )}
        {group.owner && (
          <div className="stats-card max-w-3xl space-y-3 rounded-xl p-4">
            <div className="flex flex-wrap gap-2">
              <input className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2 dark:border-slate-700"
                readOnly value={invite} aria-label={t("groups.invite")} onFocus={(event) => event.target.select()} />
              <button type="button" className="choice-pill" onClick={async () => {
                try { await navigator.clipboard.writeText(invite); setCopied(true); } catch { setCopied(false); }
              }}>{t(copied ? "duel.copied" : "shared.copy")}</button>
            </div>
            <p>{t("groups.members")} · {group.members.length}</p>
            {group.members.length > 0 && <p className="break-words text-sm">{group.members.join(", ")}</p>}
            {quizzes.length ? (
              <div className="flex flex-wrap items-center gap-2">
                <Dropdown label={t("shared.mine")} value={selected} onChange={setSelected}
                  options={quizzes.map((item) => ({ value: item.id, label: item.title }))} />
                <label className="grid gap-1 text-sm">Срок сдачи <input className="rounded-lg border border-slate-600 px-2 py-1" type="datetime-local" value={deadline} onChange={(event) => setDeadline(event.target.value)} /></label>
                <button type="button" className="gradient-btn rounded-lg px-3 py-2" disabled={busy || !selected}
                  onClick={() => change(true)}>{t("groups.assign")}</button>
              </div>
            ) : <Link to="/shared-quizzes" className="underline">{t("shared.title")}</Link>}
          </div>
        )}
        {group.joined && (
          <div className="max-w-3xl space-y-2">
            <div className="choice-pills">
              <Link className="choice-pill" to={"/groups/"+id+"/community"}>Сообщество · комнаты и проекты</Link>
              <Link className="choice-pill" to={"/company?team="+id}>IT Sprint</Link>
              <Link className="choice-pill" to={"/groups/" + id + "/chat"}>Чат группы</Link>
              <Link className="choice-pill" to={"/groups/" + id + "/assessments"}>Контрольные А/Б</Link>
              <Link className="choice-pill" to={"/school?group="+id}>{t("nav.school")} →</Link>
              <Link className="choice-pill" to={"/social?group=" + id}>Публикации и опросы</Link>
              <Link className="choice-pill" to={"/groups/" + id + "/board"}>Совместная доска</Link>
            </div>
            <GroupCourses group={group} quizzes={quizzes} url={url} refresh={()=>api(url).then(setGroup)} />
            {group.marathons && <Marathon group={group} />}
            <h2 className="font-bold">{t("nav.challenges")}</h2>
            {!group.assignments.length && <p>{t("groups.noAssignments")}</p>}
            <ul className="grid gap-2">
              {group.assignments.map((item) => (
                <li key={item.id} className="stats-card space-y-2 rounded-xl p-3">
                  <Link to={"/practice/" + item.id} className="break-words font-semibold underline">{item.title}</Link>
                  {item.deadline && <p className="text-sm">Срок · {new Date(item.deadline).toLocaleString()}</p>}
                  {group.owner && <p className="text-sm">Ещё не сдали · {item.pending.length ? item.pending.join(", ") : group.members.length ? "все сдали" : "нет участников"}</p>}
                  <ul className="text-sm">
                    {item.results.map((row) => <li key={row.username}>{row.username} · {row.score} / {item.total}</li>)}
                  </ul>
                  {item.feedback.map((note) => <p key={note.learner} className="break-words text-sm"><strong>{note.learner}</strong> · {note.message}</p>)}
                  {group.owner && <>
                    <button type="button" disabled={busy} className="choice-pill" onClick={() => startLive(item.id)}>Запустить живую викторину</button>
                    {group.members.length >= 2 && <button type="button" disabled={busy} className="choice-pill"
                      onClick={() => startLive(item.id, true)}>Запустить командную викторину</button>}
                    {!!group.members.length && <AssignmentNote url={url} item={item} members={group.members} onSaved={setGroup} />}
                  </>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </>}
    </section>
  );
}

function AssignmentNote({ url, item, members, onSaved }) {
  const [learner, setLearner] = useState(members[0]);
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState("");
  async function save(event) {
    event.preventDefault();
    setStatus("busy");
    try {
      await api(url + "feedback/", { method: "POST", body: { practice_id: item.id, learner, message } });
      onSaved(await api(url)); setMessage(""); setStatus("saved");
    } catch { setStatus("failed"); }
  }
  return <details>
    <summary className="cursor-pointer">Оставить комментарий ученику</summary>
    <form className="mt-2 grid gap-2" onSubmit={save}>
      <select aria-label="Ученик" value={learner} onChange={(e) => setLearner(e.target.value)}
        className="w-fit rounded-lg border border-slate-600 p-2">{members.map((name) => <option key={name}>{name}</option>)}</select>
      <textarea aria-label="Комментарий преподавателя" value={message} required maxLength={1800} rows={2}
        className="rounded-lg border border-slate-600 p-2" onChange={(e) => setMessage(e.target.value)} />
      <button type="submit" className="choice-pill w-fit" disabled={status === "busy"}>Сохранить комментарий</button>
      {status === "saved" && <p role="status">Комментарий сохранён.</p>}
      {status === "failed" && <p role="alert">Не удалось сохранить комментарий.</p>}
    </form>
  </details>;
}


const medals = [[3,"Старт"],[6,"Орбита"],[10,"Сверхновая"]];
function Marathon({group}) {
  const [week,setWeek] = useState(0);
  const {start,last,total,ranking} = group.marathons[week];
  const next = medals.find(([goal])=>goal>total);
  const target = next?.[0] ?? 10;
  const [now,setNow] = useState(Date.now);
  useEffect(()=>{
    const refresh=()=>setNow(Date.now());
    const timer=setInterval(refresh,10000);
    document.addEventListener("visibilitychange",refresh);
    return ()=>{clearInterval(timer);document.removeEventListener("visibilitychange",refresh)};
  },[]);
  const available = group.assignments.find(a=>!a.results.length && (!a.deadline || Date.parse(a.deadline)>now));
  const date = value=>value.slice(5).split("-").reverse().join(".");
  return <section aria-label="Марафон группы" className="space-y-3 rounded-2xl p-4"
    style={{background:"radial-gradient(ellipse at 95% 0%,#463478,transparent 58%),linear-gradient(130deg,#101933,#171531)",color:"#eff4ff",border:"1px solid #514975"}}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-xl font-bold">✦ Марафон группы</h2>
      <button type="button" className="rounded-full border px-3 py-2 text-sm" style={{color:"#e7dcff"}}
        onClick={()=>setWeek(1-week)}>{week?"Текущая неделя →":"← Прошлая неделя"}</button>
    </div>
    <p className="text-sm" style={{color:"#c2c9ec"}}>{date(start)} — {date(last)} · Душанбе · {week?"Итоги недели":"Текущая неделя"}</p>
    <div aria-live="polite"><strong className="text-2xl">{total}</strong> завершённых тестов
      <div className="my-2 h-2 overflow-hidden rounded-full" style={{background:"#404361"}}>
        <div className="h-full rounded-full" style={{width:Math.min(100,total/10*100)+"%",background:"linear-gradient(90deg,#7ee9df,#ae9bff,#ffce82)"}}/>
      </div>
      <div className="flex flex-wrap gap-2 text-sm">{medals.map(([goal,name])=>
        <span key={goal} className="rounded-full px-2 py-1" style={{background:total>=goal?"#ffdc99":"#303451",color:total>=goal?"#352111":"#d2dafd"}}>
          {total>=goal?"★":"☆"} {name} · {goal}</span>)}</div>
    </div>
    {!week && <p>{next?"До значка «"+next[1]+"» осталось "+(target-total)+".":"Все три значка недели получены!"}</p>}
    {ranking.length>0 && <details open={ranking.length<=5}>
      <summary className="cursor-pointer font-semibold">Рейтинг участников · {ranking.length}</summary>
      <ol className="mt-2 space-y-1">{ranking.map(row=><li key={row.name} className="flex items-center gap-3 rounded-lg p-2"
        style={{background:row.mine?"#394071":"#ffffff0a"}}>
        <b style={{color:"#ffdc99"}}>#{row.rank}</b><span className="min-w-0 flex-1 break-all">{row.name}{row.mine?" · ты":""}</span>
        <b>{row.done}</b></li>)}</ol>
    </details>}
    <p className="text-sm" style={{color:"#c2c9ec"}}>Каждый участник приносит одно очко за каждый завершённый тест из заданий группы. В понедельник начинается новый зачёт.</p>
    {!week && !group.owner && available && <Link className="inline-block rounded-xl px-4 py-2 font-bold" style={{background:"#bdeee7",color:"#152444"}} to={"/practice/"+available.id}>Пройти тест →</Link>}
    {!week && !group.assignments.length && <p>{group.owner?"Назначь группе первый тест, чтобы начать марафон.":"Марафон начнётся, когда в группе появятся задания."}</p>}
  </section>;
}
