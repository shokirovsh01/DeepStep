import { useEffect, useRef, useState } from "react";
import { VoicePlayer, VoiceRecorder } from "./VoiceNote";
import { api, getAccessToken, websocketUrl } from "../api/client";

export function PresenceLabel({ online, lastSeen, lang }) {
  if (online) return <span className="text-emerald-700 dark:text-emerald-300">● В сети</span>;
  if (!lastSeen) return <span>Посещение неизвестно</span>;
  const value = new Intl.DateTimeFormat(lang, { dateStyle: "short", timeStyle: "short" }).format(new Date(lastSeen));
  return <span>Последнее посещение <time dateTime={lastSeen}>{value}</time></span>;
}

function mergeMessages(before, extra) {
  const next = new Map(before.map((entry) => [entry.id, entry]));
  for (const entry of extra) next.set(entry.id, entry);
  return [...next.values()].sort((left, right) => left.id - right.id);
}

export default function LiveChat({ endpoint, socketPath, username, lang, closed = false, onUpdate, direct = false }) {
  const [messages, setMessages] = useState([]);
  const [voice, setVoice] = useState(null);
  const [recordKey, resetRecorder] = useState(0);
  const [reply, setReply] = useState(null);
  const [pin, setPin] = useState(null);
  const [mayPin, setMayPin] = useState(false);
  const refreshChat = useRef(null);
  const [older, setOlder] = useState(false);
  const [loadState, setLoadState] = useState("loading");
  const [live, setLive] = useState(false);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [sendingError, setSendingError] = useState("");
  const [olderBusy, setOlderBusy] = useState(false);
  const box = useRef(null);
  const stayAtBottom = useRef(true);
  const earlierHeight = useRef(null);
  const outgoing = useRef(null);
  const socket = useRef(null);
  const lastTyped = useRef(0);
  const [typing, showTyping] = useState(false);
  const [peer, setPeer] = useState("");
  const [read, setRead] = useState(0);
  const [mine, setMine] = useState(0);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let mounted = true;
    let cursor = null, since = "";
    let pulling = false;
    let again = false;
    let connection;
    let ready = false;
    let handshake, typingTimer;
    let reconnectAt = 0;
    const abort = new AbortController();

    function connect() {
      const token = getAccessToken();
      if (!token || !navigator.onLine || connection || Date.now() < reconnectAt) return;
      try {
        const next = new WebSocket(websocketUrl(socketPath));
        connection = next;
        handshake = window.setTimeout(() => next.close(), 8000);
        next.onopen = () => { if (mounted) next.send(JSON.stringify({ token })); };
        next.onmessage = ({ data }) => {
          if (!mounted) return;
          const event = JSON.parse(data);
          if (event.type === "ready") {
            window.clearTimeout(handshake);
            socket.current = next;
            ready = true;
            setLive(true);
            refresh();
          } else if (event.type === "typing") {
            showTyping(true);
            clearTimeout(typingTimer);
            typingTimer = setTimeout(()=>showTyping(false), 2600);
          } else if (event.type === "changed") {
            showTyping(false);
            refresh();
            onUpdate?.();
          }
        };
        next.onclose = () => {
          window.clearTimeout(handshake);
          if(socket.current===next) socket.current=null;
          connection = undefined;
          ready = false;
          reconnectAt = Date.now() + 4000;
          if (mounted) setLive(false);
        };
      } catch {
        reconnectAt = Date.now() + 4000;
      }
    }

    async function refresh() {
      if (!mounted || !navigator.onLine) return;
      if (pulling) { again = true; return; }
      pulling = true;
      try {
        let more;
        do {
          const first = cursor === null;
          const result = await api(endpoint + (first ? "" : "?after=" + cursor + "&since=" + encodeURIComponent(since)), { signal: abort.signal });
          if (!mounted) return;
          since = result.since;
          setPin(result.pin);
          setMayPin(result.mayPin);
          if (result.updates?.length) {
            const updates = new Map(result.updates.map(m => [m.id, m]));
            setMessages(old => old.map(m => updates.get(m.id) ?? m));
          }
          if (direct) {
            setPeer(result.peer);
            setRead(old=>Math.max(old,result.read));
            setMine(old=>Math.max(old,result.mine));
          }
          if (first) setOlder(Boolean(result.older));
          if (result.messages.length) {
            cursor = result.messages.at(-1).id;
            setMessages((old) => mergeMessages(old, result.messages));
          } else if (first) cursor = 0;
          setLoadState("ready");
          more = result.more;
        } while (more);
        connect();
      } catch (error) {
        if (mounted) setLoadState(error.status === 404 || error.status === 403 ? "forbidden" : "failed");
      } finally {
        pulling = false;
        if (again && mounted) {
          again = false;
          refresh();
        }
      }
    }

    const timer = window.setInterval(() => { if (!ready) refresh(); }, 4500);
    refreshChat.current = refresh;
    const safety = window.setInterval(refresh, 30000);
    window.addEventListener("online", refresh);
    refresh();
    return () => {
      mounted = false;
      abort.abort();
      clearTimeout(typingTimer);
      connection?.close();
      window.clearTimeout(handshake);
      window.clearInterval(timer);
      window.clearInterval(safety);
      window.removeEventListener("online", refresh);
    };
  }, [endpoint, onUpdate, socketPath, direct]);

  useEffect(() => {
    if (!box.current) return;
    if (earlierHeight.current !== null) {
      box.current.scrollTop += box.current.scrollHeight - earlierHeight.current;
      earlierHeight.current = null;
    } else if (stayAtBottom.current) box.current.scrollTop = box.current.scrollHeight;
  }, [messages]);

  useEffect(()=>{
    if(!direct || !box.current || loadState!=="ready") return;
    let sending=false, timer, active=true;
    const visible=new Set();
    const mark=async()=>{
      const id=Math.max(mine,...visible);
      if(!active || sending || document.hidden || id<=mine)return;
      sending=true;
      try{
        await api(endpoint,{method:"POST",body:{read:id}});
        if(active){
          setMine(id);
          window.dispatchEvent(new Event("deepstep:notifications-read"));
        }
      }catch{
        if(active)timer=setTimeout(()=>setRetry(v=>v+1),4500);
      }
    };
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries){
        const id=Number(entry.target.dataset.incoming);
        if(entry.isIntersecting)visible.add(id);
        else visible.delete(id);
      }
      mark();
    });
    box.current.querySelectorAll("[data-incoming]").forEach(node=>observer.observe(node));
    document.addEventListener("visibilitychange",mark);
    return ()=>{
      active=false;
      observer.disconnect();
      document.removeEventListener("visibilitychange",mark);
      clearTimeout(timer);
    };
  },[messages,endpoint,mine,direct,loadState,retry]);

  function edit(event){
    setBody(event.target.value);
    if(direct && event.target.value.trim() && socket.current?.readyState===1 && Date.now()-lastTyped.current>1100){
      lastTyped.current=Date.now();
      socket.current.send("typing");
    }
  }

  async function loadOlder() {
    if (!messages.length || olderBusy) return;
    setOlderBusy(true);
    try {
      const page = await api(endpoint + "?before=" + messages[0].id);
      earlierHeight.current = box.current?.scrollHeight ?? null;
      setMessages((old) => mergeMessages(old, page.messages));
      setOlder(page.older);
    } catch { setSendingError("Не удалось загрузить предыдущие сообщения."); }
    finally { setOlderBusy(false); }
  }

  async function interact(message, action) {
    setSendingError("");
    try {
      await api(endpoint, { method: "PATCH", body: {message, action} });
      refreshChat.current?.();
    } catch {
      setSendingError("Не удалось обновить сообщение. Проверь доступ к чату.");
    }
  }

  async function send(event) {
    event.preventDefault();
    const text = body.trim();
    if ((!text && !voice) || busy || closed) return;
    if (outgoing.current?.voice !== voice || outgoing.current?.body !== text || outgoing.current?.reply_to !== reply?.id) outgoing.current = { voice, body: text, reply_to: reply?.id, request_id: crypto.randomUUID() };
    setBusy(true);
    setSendingError("");
    try {
      const {voice: clip, ...fields} = outgoing.current;
      let payload = fields;
      if (clip) {
        payload = new FormData();
        for (const [key,value] of Object.entries(fields)) {
          if (value !== undefined) payload.append(key,value);
        }
        payload.append("voice",clip,"note.pcm");
      }
      const sent = await api(endpoint, { method: "POST", body: payload, signal: AbortSignal.timeout?.(12000) });
      stayAtBottom.current = true;
      setMessages((old) => mergeMessages(old, [sent]));
      setBody("");
      if (clip) { setVoice(null); resetRecorder(k=>k+1); }
      setReply(null);
      outgoing.current = null;
    } catch (error) {
      if (error.status === 409) onUpdate?.();
      setSendingError(error.status === 409 ? "Обращение закрыто." : "Сообщение не отправилось. Попробуй ещё раз.");
    } finally { setBusy(false); }
  }

  if (loadState === "forbidden") return <p role="alert">У тебя нет доступа к этому чату.</p>;
  const clock = new Intl.DateTimeFormat(lang, { dateStyle: "short", timeStyle: "short" });
  return <section className="messages74 glass-panel min-w-0 space-y-3 rounded-2xl p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-1">
      <h2 className="font-bold">{peer || "Сообщения"}</h2>
      <span className={live ? "text-sm text-emerald-700 dark:text-emerald-300" : "text-sm opacity-75"}>
        {live ? "● Чат в реальном времени" : "Обновление по сети"}
      </span>
    </div>
    {loadState === "loading" && <p role="status">Загружаю сообщения…</p>}
    {loadState === "failed" && <p role="status">Не удалось обновить чат. Повторяю подключение…</p>}
    {pin && <aside className="rounded-xl border-l-4 border-amber-400 bg-amber-400/10 p-3 text-sm [overflow-wrap:anywhere]">
      <strong>Закреплено · {pin.author}</strong>
      {mayPin && !closed && <button className="ml-3 underline" onClick={()=>interact(pin.id,"unpin")}>Открепить</button>}
      <p>{pin.body}</p>
    </aside>}
    {older && <button type="button" className="choice-pill" disabled={olderBusy} onClick={loadOlder}>Загрузить предыдущие</button>}
    <div className="max-h-[55vh] min-h-20 overflow-y-auto" ref={box} onScroll={(event) => {
      const scroll = event.currentTarget;
      stayAtBottom.current = scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 48;
    }}>
      {!messages.length && loadState === "ready" && <p className="text-sm opacity-75">Здесь пока нет сообщений.</p>}
      <ul className="grid gap-2" aria-label="Переписка" aria-live="polite">
        {messages.map((message) => <li data-self={message.author===username} data-incoming={direct && message.author!==username ? message.id : undefined} key={message.id} className={"max-w-full rounded-xl border border-slate-400/40 p-2.5 sm:max-w-[85%] " +
          (message.author === username ? "justify-self-end bg-indigo-500/15" : "justify-self-start bg-slate-500/10")}>
          <div className="flex flex-wrap gap-x-2 text-xs">
            <strong>{message.author}{message.staff && " · Администрация"}</strong>
            <time dateTime={message.created_at} className="opacity-75">{clock.format(new Date(message.created_at))}</time>
            {direct && message.author===username && <span>{message.id<=read?"✓✓ Прочитано":"✓ Отправлено"}</span>}
          </div>
          {message.reply && <blockquote className="my-1 border-l-2 border-indigo-400 pl-2 text-sm opacity-80 [overflow-wrap:anywhere]">
            <strong>{message.reply.author}</strong> · {message.reply.body}
          </blockquote>}
          <p className="mt-0.5 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{message.body}</p>
          {message.voice_seconds > 0 && <VoicePlayer endpoint={endpoint} message={message}/>}
          <div className="mt-1 flex flex-wrap items-center gap-1 text-xs">
            {["👍","❤️","🔥","😂"].map(icon => {
              const active = message.mineReaction === icon;
              if (closed && !message.counts?.[icon]) return null;
              return <button key={icon} disabled={closed} aria-pressed={active}
                className="min-h-9 min-w-9 rounded-full px-2 hover:bg-indigo-400/20 aria-pressed:bg-indigo-400/30 aria-pressed:ring-1"
                onClick={()=>interact(message.id,active ? "clear" : icon)}>{icon} {message.counts?.[icon]}</button>;
            })}
            {!closed && <button disabled={busy} className="min-h-9 px-2 hover:underline" onClick={()=>{
              setReply(message);
              box.current?.parentElement.querySelector("form textarea")?.focus();
            }}>Ответить</button>}
            {!closed && mayPin && pin?.id !== message.id && <button className="min-h-9 px-2 hover:underline" onClick={()=>interact(message.id,"pin")}>Закрепить</button>}
          </div>
        </li>)}
      </ul>
    </div>
    {direct && <div role="status" className="min-h-5 text-sm">{typing ? peer+" печатает…" : ""}</div>}
    {reply && !closed && <div className="flex items-center gap-2 rounded-xl bg-indigo-400/10 p-2 text-sm">
      <span className="truncate">Ответ для {reply.author} · {reply.body}</span>
      <button disabled={busy} className="ml-auto p-2" onClick={()=>setReply(null)}>Отмена</button>
    </div>}
    {closed ? <p role="status">Обращение закрыто.</p> : <form onSubmit={send} className="grid gap-2">
      <label className="grid gap-1 text-sm font-semibold">Сообщение
        <textarea value={body} maxLength={2000} rows={2} disabled={busy}
          className="min-w-0 rounded-xl border border-slate-400/60 p-2.5"
          onChange={edit} required={!voice} />
      </label>
      <VoiceRecorder key={recordKey} disabled={busy} onChange={setVoice}/>
      <button className="gradient-btn w-fit rounded-xl px-4 py-2" type="submit" disabled={busy || (!voice && !body.trim())}>Отправить</button>
    </form>}
    {sendingError && <p role="alert">{sendingError}</p>}
  </section>;
}

