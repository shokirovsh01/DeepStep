import {useEffect, useRef, useState} from "react";
import {SoundCheck} from "./VoiceExtras";

async function ping(signal) {
  const start = performance.now();
  const response = await fetch("/api/v1/health/", {signal, cache:"no-store"});
  if (!response.ok || !response.headers.get("content-type")?.includes("json")) throw Error();
  await response.json();
  return Math.round(performance.now() - start);
}

export default function DeviceCheck() {
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const running = useRef(null);
  useEffect(() => () => running.current?.(), []);

  function check() {
    if (running.current) return;
    setBusy(true);
    setResult(null);
    const controller = new AbortController();
    let frame, count = 0, start, fps, network;
    const timer = setTimeout(() => {
      controller.abort();
      network ??= "Нет ответа за 6 секунд";
      fps ??= "Повтори на активной вкладке";
      finish();
    }, 6000);

    function cancel() {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      controller.abort();
      document.removeEventListener("visibilitychange", visibility);
      running.current = null;
    }
    function visibility() {
      if (document.hidden) {
        cancelAnimationFrame(frame);
        fps = "Вкладка была скрыта. Повтори тест";
        finish();
      }
    }
    function finish() {
      if (running.current !== cancel || !fps || !network) return;
      cancel();
      setResult([
        ["Ответ DeepStep", network],
        ["Отрисовка страницы", fps],
        ["Голосовые вызовы", typeof RTCPeerConnection === "function" ? "WebRTC поддерживается" : "WebRTC недоступен"],
        ["Доступ к аудио", !window.isSecureContext ? "Открой сайт по HTTPS" :
          navigator.mediaDevices?.getUserMedia ? "Можно запросить" : "Недоступен"],
        ["Анимации", matchMedia("(prefers-reduced-motion: reduce)").matches ? "Система просит уменьшить движение" : "Без системного ограничения"]
      ]);
      setBusy(false);
    }
    function sample(time) {
      start ??= time;
      if (time - start < 1500) {
        count++;
        frame = requestAnimationFrame(sample);
      } else {
        const rate = Math.round(1000 * count / (time - start));
        fps = rate + " FPS" + (rate < 30 ? " · попробуй облегчённую графику" : "");
        finish();
      }
    }
    running.current = cancel;
    document.addEventListener("visibilitychange", visibility);
    frame = requestAnimationFrame(sample);
    ping(controller.signal).then(ms => {
      network = ms + " мс" + (ms > 800 ? " · медленный ответ" : "");
    }).catch(() => { network = "Проверь сеть и повтори тест"; }).finally(finish);
  }

  return <details className="glass-panel rounded-2xl p-4">
    <summary className="cursor-pointer font-bold">Диагностика устройства и связи</summary>
    <div className="mt-4 grid gap-4">
      <p>Проверь связь с DeepStep и плавность этой страницы. Оставь вкладку открытой на несколько секунд.</p>
      <button type="button" className="choice-pill justify-self-start" disabled={busy} onClick={check}>
        {busy ? "Проверяю…" : result ? "Проверить ещё раз" : "Запустить проверку"}
      </button>
      <div role="status">{result && <dl className="grid gap-2 sm:grid-cols-2">
        {result.map(([name, value]) => <div key={name} className="rounded-xl border border-slate-400/30 p-3">
          <dt className="text-sm opacity-80">{name}</dt><dd className="font-bold">{value}</dd>
        </div>)}
      </dl>}</div>
      <p>Отдельная проверка голоса запросит микрофон и проверит доступность ретранслятора. Запись не сохраняется.</p>
      <SoundCheck/>
    </div>
  </details>;
}
