import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api/client";
import LiveChat from "../components/LiveChat";
import DeviceCheck from "../components/DeviceCheck";
import PageIntro from "../components/PageIntro";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";

const url = "/support/";
const tips = [
  ["Страница или чат не обновляется", "Проверь подключение и обнови страницу. Если чат переподключается, подожди несколько секунд: сохранённые сообщения подтянутся."],
  ["Задание или разбор не загрузился", "Открой задание повторно. Если разбор ещё идёт, подожди и проверь «Мои работы» перед повторной отправкой."],
  ["Не вижу свои результаты", "Убедись, что вошёл в тот аккаунт, где выполнял задания, и проверь раздел «Мои работы»."],
  ["Проблема повторяется", "В обращении укажи страницу, что нажал, что ожидал увидеть и что произошло. Добавь текст ошибки, если он есть."],
];

function Tips() {
  return <section className="glass-panel space-y-2 rounded-2xl p-4">
    <h2 className="font-bold">Если что-то не работает</h2>
    {tips.map(([question, answer]) => <details key={question} className="rounded-lg border border-slate-400/35 p-2.5">
      <summary className="cursor-pointer font-semibold">{question}</summary>
      <p className="mt-2 text-sm">{answer}</p>
    </details>)}
  </section>;
}

export default function Support() {
  const { threadId } = useParams();
  const { user, loading } = useAuth();
  const { t } = useI18n();
  return <div className="mx-auto max-w-5xl space-y-4">
    <PageIntro title={t("nav.support")} tone="blue" icon="assistant" />
    {loading ? <p role="status">{t("common.loading")}</p> : !user ? <>
      <Link to="/login" state={{ next: threadId ? url + threadId : "/support" }} className="gradient-btn inline-flex px-4 py-2">
        Войти, чтобы написать в поддержку
      </Link>
      <Tips />
    </> : threadId ? <Thread key={user.username + ":" + threadId} id={threadId} user={user} /> : <>
      <DeviceCheck />
      <Inbox key={user.username} staff={user.is_staff} />
      <Tips />
    </>}
  </div>;
}

function Inbox({ staff }) {
  const navigate = useNavigate();
  const { lang } = useI18n();
  const [page, setPage] = useState(1);
  const [list, setList] = useState(null);
  const [shot,attach]=useState(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState("");
  const current = list?.page === page ? list : null;
  const format = new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeStyle: "short" });

  useEffect(() => {
    const request = new AbortController();
    api(url + "?page=" + page, { signal: request.signal })
      .then((data) => { if (!request.signal.aborted) setList({ page, data }); })
      .catch(() => { if (!request.signal.aborted) setList({ page, error: true }); });
    return () => request.abort();
  }, [page]);

  async function create(event) {
    event.preventDefault();
    if (busy || !subject.trim() || !body.trim()) return;
    setBusy(true);
    setIssue("");
    try {
      const form=new FormData();
      form.set("subject",subject);
      form.set("body",body);
      if(shot)form.set("screenshot",shot);
      const thread = await api(url, { method: "POST", body: form, signal: AbortSignal.timeout?.(12000) });
      navigate(url + thread.id);
    } catch { setIssue("Не удалось создать обращение. Проверь соединение и попробуй снова."); }
    finally { setBusy(false); }
  }

  return <div className="grid items-start gap-4 md:grid-cols-2">
    <section className="glass-panel space-y-3 rounded-2xl p-4">
      <h2 className="font-bold">{staff ? "Обращения пользователей" : "Мои обращения"}</h2>
      {!current && <p role="status">Загружаю обращения…</p>}
      {current?.error && <p role="alert">Не удалось загрузить обращения.</p>}
      {current?.data && (current.data.results.length ? <ul className="grid gap-2">
        {current.data.results.map((item) => <li key={item.id}>
          <Link to={url + item.id} className="desk-format">
            <div className="min-w-0 break-words">
              <strong>{item.subject}</strong>
              <small className="block">{staff && item.owner + " · "}{item.closed ? "Закрыто" : "Открыто"}</small>
              <time className="text-xs opacity-75" dateTime={item.updated_at}>{format.format(new Date(item.updated_at))}</time>
            </div><span aria-hidden="true">→</span>
          </Link>
        </li>)}
      </ul> : <p>Обращений пока нет.</p>)}
      {(page > 1 || current?.data?.next) && <div className="choice-pills">
        <button type="button" className="choice-pill" disabled={page === 1} onClick={() => setPage(page - 1)}>Назад</button>
        <span className="self-center text-sm">{page}</span>
        <button type="button" className="choice-pill" disabled={!current?.data?.next} onClick={() => setPage(page + 1)}>Вперёд</button>
      </div>}
    </section>
    <section className="glass-panel space-y-3 rounded-2xl p-4">
      <h2 className="font-bold">Написать администрации</h2>
      <form onSubmit={create} className="grid gap-3">
        <label className="grid gap-1 text-sm font-semibold">Тема
          <input required maxLength={120} value={subject} disabled={busy} onChange={(event) => setSubject(event.target.value)}
            className="rounded-xl border border-slate-400/60 p-2.5" />
        </label>
        <label className="grid gap-1 text-sm font-semibold">Что произошло
          <textarea required maxLength={2000} rows={4} value={body} disabled={busy} onChange={(event) => setBody(event.target.value)}
            placeholder="Страница, шаги и текст ошибки"
            className="rounded-xl border border-slate-400/60 p-2.5" />
        </label>
        <label className="grid gap-2 text-sm min-w-0">Скриншот · PNG, JPG или WebP до 2 МБ
          <input className="w-full min-w-0" type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={e=>{
            const file=e.target.files[0];
            if(file?.size>2097152){attach(null);e.target.value="";setIssue("Выбери изображение до 2 МБ.");return}
            attach(file);setIssue("");
          }}/>
          <small>Скрой пароли и личные данные перед отправкой.</small>
        </label>
        <button type="submit" className="gradient-btn w-fit rounded-xl px-4 py-2" disabled={busy || !subject.trim() || !body.trim()}>
          Создать обращение
        </button>
      </form>
      {issue && <p role="alert">{issue}</p>}
    </section>
  </div>;
}

function Thread({ id, user }) {
  const { lang } = useI18n();
  const [thread, setThread] = useState(null);
  const [issue, setIssue] = useState("");
  const [busy, setBusy] = useState(false);
  const address = url + id + "/";
  const refresh = useCallback(() => {
    api(address).then((data) => {
      setThread((previous) => !previous || data.updated_at >= previous.updated_at ? data : previous);
      setIssue("");
    }).catch(() => setIssue("Обращение недоступно."));
  }, [address]);

  useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, 20000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  async function changeStatus() {
    if (busy || !thread) return;
    setBusy(true);
    try {
      setThread(await api(address, { method: "PATCH", body: { closed: !thread.closed },
        signal: AbortSignal.timeout?.(10000) }));
    } catch { setIssue("Не удалось изменить статус обращения."); }
    finally { setBusy(false); }
  }

  return <div className="space-y-3">
    <Link className="choice-pill inline-flex" to="/support">← К обращениям</Link>
    {issue && <p role="alert">{issue}</p>}
    {thread ? <>
      {thread.screenshot&&<details><summary>Скриншот обращения</summary><img className="max-w-full rounded-xl" src={thread.screenshot} alt="Скриншот ошибки"/></details>}
      <header className="glass-panel flex flex-wrap items-center justify-between gap-2 rounded-2xl p-4">
        <div>
          <h2 className="break-words text-xl font-bold">{thread.subject}</h2>
          <p className="text-sm">{thread.closed ? "Закрыто" : "Открыто"} · {thread.owner}</p>
        </div>
        {user.is_staff && <button type="button" className="choice-pill" disabled={busy} onClick={changeStatus}>
          {thread.closed ? "Открыть снова" : "Закрыть обращение"}
        </button>}
      </header>
      <LiveChat endpoint={address + "messages/"} socketPath={"/ws/chess/chat/support/" + id + "/"}
        username={user.username} lang={lang} closed={thread.closed} onUpdate={refresh} />
    </> : !issue && <p role="status">Загружаю обращение…</p>}
  </div>;
}
