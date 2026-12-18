import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, getAccessToken, websocketUrl } from "../api/client";
import Dropdown from "../components/Dropdown";
import PageIntro from "../components/PageIntro";
import { useAuth } from "../context/useAuth";
import "./classroom.css";

const box = "stats-card rounded-xl p-4";
const field = "rounded-lg border border-slate-400 px-3 py-2";
const primary = "gradient-btn rounded-lg px-4 py-2";
const failed = "Не удалось загрузить данные или выполнить действие. Попробуй ещё раз.";
const groupApi = (id) => "/practice/groups/" + id + "/";

function GroupBack({ id }) {
  return <Link className="choice-pill inline-flex" to={"/groups/" + id}>← Учебная группа</Link>;
}

function useClassroomData(endpoint) {
  const [state, setState] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    api(endpoint, { signal: controller.signal }).then((data) => {
      if (!controller.signal.aborted) setState({ endpoint, data });
    }).catch(() => { if (!controller.signal.aborted) setState({ endpoint, failed: true }); });
    return () => controller.abort();
  }, [endpoint]);
  return state?.endpoint === endpoint ? state : null;
}

export function GroupAssessments() {
  const { groupId } = useParams();
  const { user, loading } = useAuth();
  return <section className="space-y-4">
    <GroupBack id={groupId} /><PageIntro title="Контрольные А/Б" description="Варианты с одинаковым набором тем и уровнем сложности." />
    {user ? <AssessmentList key={groupId + user.username} id={groupId} />
      : loading ? <p role="status">Загрузка…</p> : <Link className="choice-pill" to="/login">Войти</Link>}
  </section>;
}

function AssessmentList({ id }) {
  const endpoint = groupApi(id) + "assessments/";
  const state = useClassroomData(endpoint);
  const publicBank = useClassroomData("/challenges/quiz/categories/");
  const [chosen, setChosen] = useState([]);
  const [title, setTitle] = useState("");
  const [difficulty, setDifficulty] = useState(2);
  const [count, setCount] = useState(1);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  async function create(event) {
    event.preventDefault();
    setError(""); setBusy(true);
    try {
      const item = await api(endpoint, { method: "POST", body: { title, categories: chosen, difficulty, per_subject: count } });
      navigate("/assessment/" + item.id);
    } catch (error) { setError(typeof error.data?.detail === "string" ? error.data.detail : failed); }
    finally { setBusy(false); }
  }

  if (!state || state.failed) return <p role={state ? "alert" : "status"}>{state ? failed : "Загрузка…"}</p>;
  const { owner, items } = state.data;
  return <>
    {owner && <form onSubmit={create} className={box + " max-w-3xl space-y-3"}>
      <label className="grid gap-1">Название <input className={field} value={title} maxLength={120} required onChange={(event) => setTitle(event.target.value)} /></label>
      <fieldset className="min-w-0"><legend className="font-bold">Темы контрольной · до 6</legend>
        {publicBank?.failed && <p role="alert">{failed}</p>}
        <div className="choice-pills mt-2">{publicBank?.data?.map((item) => <button type="button" className="choice-pill"
          key={item.slug} aria-pressed={chosen.includes(item.slug)} disabled={chosen.length >= 6 && !chosen.includes(item.slug)}
          onClick={() => setChosen(chosen.includes(item.slug) ? chosen.filter((slug) => slug !== item.slug) : [...chosen, item.slug])}>{item.name}</button>)}</div>
      </fieldset>
      <div className="flex flex-wrap gap-3">
        <div className="grid gap-1"><span>Сложность</span><Dropdown label="Сложность" value={difficulty} onChange={setDifficulty}
          options={["Базовая", "Средняя", "Сложная"].map((label, index) => ({ value: index + 1, label }))} /></div>
        <div className="grid gap-1"><span>Вопросов на тему</span><Dropdown label="Вопросов на тему" value={count} onChange={setCount}
          options={[1, 2, 3].map((value) => ({ value, label: String(value) }))} /></div>
      </div>
      {error && <p role="alert">{error}</p>}
      <button className={primary} disabled={busy || !chosen.length} type="submit">Создать варианты А и Б</button>
    </form>}
    <section className={box + " max-w-3xl space-y-2"}>
      <h2 className="font-bold">Контрольные группы</h2>
      {!items.length && <p>Контрольных пока нет.</p>}
      <ul>{items.map((item) => <li key={item.id}>
        <Link className="desk-format" to={"/assessment/" + item.id}>{item.title}<span aria-hidden="true">›</span></Link>
      </li>)}</ul>
    </section>
  </>;
}

export function AssessmentPage() {
  const { id } = useParams();
  const { user, loading } = useAuth();
  return user ? <AssessmentDetail key={id + user.username} id={id} /> :
    loading ? <p role="status">Загрузка…</p> : <Link className="choice-pill" to="/login">Войти</Link>;
}

function AssessmentDetail({ id }) {
  const state = useClassroomData("/practice/assessments/" + id + "/");
  const [variant, setVariant] = useState(0);
  const [share, setShare] = useState("");
  if (!state || state.failed) return <p role={state ? "alert" : "status"}>{state ? failed : "Загрузка…"}</p>;
  const data = state.data;
  const sheet = data.variants?.[variant];
  return <section className="space-y-4">
    <div className="worksheet-screen space-y-4">
      <Link className="choice-pill inline-flex" to={"/groups/" + data.group + "/assessments"}>← Контрольные группы</Link>
      <PageIntro title={data.title} />
      {data.practice_id && <Link to={"/practice/" + data.practice_id} className={"inline-flex " + primary}>Открыть мой вариант</Link>}
      {sheet && <>
        <div className="choice-pills">
          {["А", "Б"].map((label, index) => <button key={label} className="choice-pill" type="button" aria-pressed={index === variant}
            onClick={() => setVariant(index)}>Вариант {label}</button>)}
          <button className="choice-pill" type="button" onClick={() => window.print()}>Распечатать вариант</button>
          <button className="choice-pill" type="button" onClick={async () => {
            const url = window.location.href;
            try { await navigator.clipboard.writeText(url); setShare("Ссылка скопирована."); }
            catch { setShare(url); }
          }}>Скопировать ссылку для группы</button>
          <Link className="choice-pill" to={"/practice/" + sheet.id}>Открыть как задание</Link>
        </div>
        {share && <p role="status" className="break-all text-sm">{share}</p>}
        <details className={box}><summary className="cursor-pointer font-bold">Вопросы варианта</summary>
          <ol className="list-decimal space-y-2 pl-5">{sheet.questions.map((item) => <li key={item.bank_id}>{item.prompt}</li>)}</ol></details>
        <section className={box + " space-y-2"}>
          <h2 className="font-bold">Сдали {data.scores.length} из {data.participants}</h2>
          <ul>{data.scores.map((row) => <li key={row.username}>{row.username} · {row.variant} · {row.score} из {row.total}</li>)}</ul>
        </section>
        <section className={box + " space-y-2"}>
          <h2 className="font-bold">Вопросы с ошибками</h2>
          {data.hardest.length ? <ol className="list-decimal space-y-2 pl-5">{data.hardest.map((row) => <li key={row.id}>
            <strong>{row.prompt}</strong><p>{row.subject} · неверных ответов {row.wrong} из {row.total}</p>
          </li>)}</ol> : <p>Ошибки появятся после сдачи работ.</p>}
        </section>
      </>}
    </div>
    {sheet && <div className="assessment-paper">
      <h1>{data.title} · Вариант {variant === 0 ? "А" : "Б"}</h1>
      <p>Имя _____________________________________ Дата ______________</p>
      <ol>{sheet.questions.map((item) => <li key={item.bank_id}>
        {item.prompt}<ol>{item.options.map((option) => <li key={option}>{option}</li>)}</ol>
      </li>)}</ol>
    </div>}
  </section>;
}

export function GroupBoard() {
  const { groupId } = useParams();
  const { user, loading } = useAuth();
  return <section className="space-y-4">
    <GroupBack id={groupId} /><PageIntro title="Совместная доска" description="Рисуйте схему и обсуждайте отдельные шаги решения." />
    {user ? <BoardRoom key={groupId + user.username} id={groupId} username={user.username} /> :
      loading ? <p role="status">Загрузка…</p> : <Link className="choice-pill" to="/login">Войти</Link>}
  </section>;
}

function makeRequestId() {
  const raw = crypto.getRandomValues(new Uint8Array(16));
  raw[6] = (raw[6] & 15) | 64;
  raw[8] = (raw[8] & 63) | 128;
  return [...raw].map((part, index) => ([4, 6, 8, 10].includes(index) ? "-" : "") + part.toString(16).padStart(2, "0")).join("");
}

function BoardRoom({ id, username }) {
  const [loaded, setLoaded] = useState(false);
  const [items, setItems] = useState([]);
  const [preview, setPreview] = useState([]);
  const [message, setMessage] = useState("");
  const [reply, setReply] = useState(null);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [unsent, setUnsent] = useState(null);
  const cursor = useRef(0);
  const stroke = useRef(null);
  const board = useRef(null);
  const [tool,setTool] = useState("pen");
  const [live,setLive] = useState(false);
  const endpoint = groupApi(id) + "board/";

  useEffect(() => {
    const controller = new AbortController();
    let busy = false, queued = false, socket, handshake, reconnect, timer;
    function stop() {
      controller.abort();
      clearTimeout(handshake);
      clearTimeout(reconnect);
      clearInterval(timer);
      socket?.close();
      document.removeEventListener("visibilitychange", poll);
    }
    async function poll() {
      if (document.hidden || controller.signal.aborted) return;
      if (busy) { queued = true; return; }
      busy = true;
      try {
        const result = await api(endpoint + "?after=" + cursor.current, { signal: controller.signal });
        if (controller.signal.aborted) return;
        if (result.items.length) {
          cursor.current = result.items.at(-1).id;
          setItems((old) => merge(old, result.items));
        }
        setLoaded(true);
        setError(old => old === "Нет связи с доской. Повторяем попытку…" ? "" : old);
      } catch (error) {
        if (controller.signal.aborted) return;
        if ([403,404].includes(error.status)) {
          stop();
          setLoaded(false);
          setItems([]);
          setError("Доска доступна только участникам группы.");
        } else setError("Нет связи с доской. Повторяем попытку…");
      } finally {
        busy = false;
        if (queued) { queued = false; poll(); }
      }
    }
    function schedule(connected) {
      clearInterval(timer);
      timer = setInterval(poll, connected ? 12000 : 1800);
      setLive(connected);
    }
    function connect() {
      if (controller.signal.aborted) return;
      const token = getAccessToken();
      if (!token || !navigator.onLine) { reconnect = setTimeout(connect,5000); return; }
      try {
        socket = new WebSocket(websocketUrl("/ws/chess/chat/group/" + id + "/"));
      } catch { reconnect = setTimeout(connect,5000); return; }
      handshake = setTimeout(() => socket.close(),8000);
      socket.onopen = () => socket.send(JSON.stringify({token}));
      socket.onmessage = ({data}) => {
        if (controller.signal.aborted) return;
        const {type} = JSON.parse(data);
        if (type === "ready") { clearTimeout(handshake); schedule(true); }
        if (type === "ready" || type === "changed") poll();
      };
      socket.onclose = () => {
        if (controller.signal.aborted) return;
        clearTimeout(handshake);
        schedule(false);
        reconnect = setTimeout(connect,5000);
      };
    }
    schedule(false);
    poll();
    connect();
    document.addEventListener("visibilitychange", poll);
    return stop;
  }, [endpoint,id]);

  function download() {
    const copy = board.current.cloneNode(true);
    copy.removeAttribute("class");
    copy.setAttribute("width","1440");
    copy.setAttribute("height","720");
    copy.insertAdjacentHTML("afterbegin",'<rect width="720" height="360" fill="#f1f7fd"/>');
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], {type:"image/svg+xml"}));
    const link = document.createElement("a");
    link.href = url;
    link.download = "DeepStep-board.svg";
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  async function send(body) {
    setSending(true); setError("");
    try {
      const item = await api(endpoint, { method: "POST", body });
      setItems((old) => merge(old, [item]));
      if (body.message) setMessage("");
      setUnsent(null);
    } catch (error) {
      setUnsent(body);
      setError(typeof error.data?.detail === "string" ? error.data.detail : failed);
    } finally { setSending(false); }
  }

  function position(event) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const clamp = (value) => Math.round(Math.max(0, Math.min(1, value)) * 10000) / 10000;
    return [clamp((event.clientX - bounds.left) / bounds.width), clamp((event.clientY - bounds.top) / bounds.height)];
  }

  function down(event) {
    if (!event.isPrimary || event.button !== 0 || !loaded || sending || unsent) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    stroke.current = { id: event.pointerId, points: [position(event)] };
    setPreview(stroke.current.points);
  }

  function move(event) {
    if (stroke.current?.id !== event.pointerId) return;
    const points = stroke.current.points;
    const next = position(event);
    if (tool !== "pen") {
      const [x,y] = points[0];
      const [u,v] = next;
      stroke.current.points = tool === "line" ? [points[0],next] : [points[0],[u,y],next,[x,v],points[0]];
      setPreview(stroke.current.points);
      return;
    }
    if (points.length >= 240) {
      stroke.current.points = [...points.filter((_,i)=>i%2===0),next];
      setPreview(stroke.current.points);
      return;
    }
    if (Math.hypot(next[0] - points.at(-1)[0], next[1] - points.at(-1)[1]) < .003) return;
    points.push(next); setPreview([...points]);
  }

  function end(event, cancelled) {
    if (stroke.current?.id !== event.pointerId) return;
    if (!cancelled) move(event);
    const points = stroke.current.points;
    stroke.current = null; setPreview([]);
    if (!cancelled) send({ request_id: makeRequestId(), points });
  }

  const drawings = items.filter((item) => item.points.length);
  const comments = items.filter((item) => item.message);
  return <div className="max-w-4xl space-y-3">
    {!loaded && !error && <p role="status">Загрузка…</p>}
    {error && <p role="alert">{error}</p>}
    {unsent && <div className="choice-pills">
      <button className="choice-pill" type="button" disabled={sending} onClick={() => send(unsent)}>Повторить отправку</button>
      <button className="choice-pill" type="button" disabled={sending} onClick={() => { setUnsent(null); setError(""); }}>Отменить запись</button>
    </div>}
    {loaded && <>
      <div className="choice-pills" role="group" aria-label="Инструменты доски">
        {[["pen","✎ Карандаш"],["line","╱ Линия"],["rect","▭ Прямоугольник"]].map(([key,label])=>
          <button key={key} type="button" className="choice-pill" aria-pressed={tool===key} onClick={()=>setTool(key)}>{label}</button>)}
        <button type="button" className="choice-pill" onClick={download} disabled={!drawings.length}>↓ Скачать SVG</button>
        <small style={{alignSelf:"center"}}>{live?"🟢 В эфире":"Периодическая синхронизация"} · {items.length}/350</small>
      </div>
      <svg ref={board} className="shared-board" viewBox="0 0 720 360" preserveAspectRatio="none" role="img" aria-label="Общее поле для рисунков"
        onPointerDown={down} onPointerMove={move} onPointerUp={(e) => end(e, false)} onPointerCancel={(e) => end(e, true)}>
        {drawings.map((item) => <Drawing key={item.id} points={item.points} active={reply === item.id} own={item.author === username} />)}
        {preview.length > 0 && <Drawing points={preview} own />}
      </svg>
      <div className="choice-pills" aria-label="Шаг для комментария">
        <button type="button" className="choice-pill" aria-pressed={!reply} onClick={() => setReply(null)}>Ко всей доске</button>
        {drawings.slice(-12).map((item) => <button key={item.id} type="button" className="choice-pill" aria-pressed={reply === item.id}
          onClick={() => setReply(item.id)}>Рисунок {item.id} · {item.author}</button>)}
      </div>
      <form className="flex flex-wrap gap-2" onSubmit={(event) => {
        event.preventDefault(); if (!message.trim() || sending || unsent) return;
        send({ request_id: makeRequestId(), message: message.trim(), ...(reply ? { on_stroke: reply } : {}) });
      }}>
        <input className={field + " min-w-0 flex-1"} aria-label="Комментарий" maxLength={500} value={message} required
          onChange={(event) => setMessage(event.target.value)} placeholder="Комментарий к рисунку или доске" />
        <button type="submit" className={primary} disabled={sending || Boolean(unsent)}>Добавить комментарий</button>
      </form>
      <ul className="space-y-2">{comments.map((item) => <li key={item.id} className={box}>
        <strong>{item.author}{item.on_stroke ? " · рисунок " + item.on_stroke : ""}</strong>
        <p className="break-words">{item.message}</p>
      </li>)}</ul>
    </>}
  </div>;
}

function merge(previous, incoming) {
  return [...new Map([...previous, ...incoming].map((item) => [item.id, item])).values()].sort((a, b) => a.id - b.id);
}

function Drawing({ points, own, active }) {
  const color = active ? "#e28d38" : own ? "#346cc2" : "#307d60";
  if (points.length === 1) return <circle cx={points[0][0] * 720} cy={points[0][1] * 360} r="3" fill={color} />;
  return <polyline points={points.map(([x, y]) => x * 720 + "," + y * 360).join(" ")}
    fill="none" stroke={color} strokeWidth={active ? 5 : 3} strokeLinecap="round" strokeLinejoin="round" />;
}
