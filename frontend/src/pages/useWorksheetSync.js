import { useEffect, useRef, useState } from "react";
import { api } from "../api/client";

const path = "/practice/worksheet/";

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)); }
  catch { return null; }
}

function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch { /* The current tab can still sync with the account. */ }
}

function mergeHistory(first, second) {
  const entries = new Map();
  for (const item of [...first, ...second]) {
    entries.set(JSON.stringify([item.subject, item.level, item.score, Date.parse(item.date)]), item);
  }
  return [...entries.values()].sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 12);
}

export function useWorksheetSync(account, initialData) {
  const key = "deepstep-worksheets:" + (account || "guest");
  const syncKey = key + ":sync";
  const [state, setState] = useState(() => {
    const saved = read(key);
    const data = initialData(saved);
    const metadata = read(syncKey);
    return {
      data,
      revision: metadata?.revision || 0,
      dirty: Boolean(metadata?.dirty || (data.round && data.round !== saved?.round) ||
        (!metadata && (data.round || data.history.length))),
      remote: null,
      status: account ? "loading" : "local",
    };
  });
  const current = useRef(state);
  const schedule = useRef(() => {});

  useEffect(() => {
    if (!account) {
      write(key, current.current.data);
      return;
    }
    let active = true;
    let busy = false;
    let queued = false;
    let timer;

    function apply(snapshot, status, data = snapshot.data || current.current.data, dirty = false) {
      current.current = { data, revision: snapshot.revision, dirty, remote: null, status };
      write(key, data);
      write(syncKey, { revision: snapshot.revision, dirty });
      if (active) setState(current.current);
    }

    function conflict(snapshot) {
      current.current = { ...current.current, status: "conflict", remote: snapshot };
      if (active) setState(current.current);
    }

    async function sync() {
      if (current.current.remote) return;
      if (busy) { queued = true; return; }
      busy = true;
      try {
        if (current.current.status !== "pending") {
          const snapshot = await api(path + "?account=" + encodeURIComponent(account));
          if (!active) return;
          if (!current.current.dirty) {
            apply(snapshot, "saved");
            return;
          }
        }

        const sent = current.current;
        if (!sent.dirty) return;
        const snapshot = await api(path, {
          method: "PUT", body: { account, revision: sent.revision, data: sent.data },
        });
        if (!active) return;
        const modified = current.current.data !== sent.data;
        apply(snapshot, modified ? "pending" : "saved", modified ? current.current.data : snapshot.data, modified);
        queued ||= modified;
      } catch (error) {
        if (!active) return;
        if (error.status === 409 && error.data?.data) {
          conflict(error.data);
        } else {
          current.current = { ...current.current, status: "offline" };
          setState(current.current);
        }
      } finally {
        busy = false;
        if (active && queued) {
          queued = false;
          schedule.current(0);
        }
      }
    }

    function refresh() {
      if (!active || current.current.remote) return;
      clearTimeout(timer);
      void sync();
    }
    function onVisibilityChange() {
      if (document.visibilityState === "hidden" && current.current.dirty) refresh();
    }

    schedule.current = (delay = 450) => {
      clearTimeout(timer);
      timer = setTimeout(refresh, delay);
    };
    schedule.current(0);
    window.addEventListener("online", refresh);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      if (!busy && current.current.dirty && current.current.status === "pending") refresh();
      active = false;
      clearTimeout(timer);
      window.removeEventListener("online", refresh);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [account, key, syncKey]);

  function setData(update) {
    const previous = current.current;
    const data = update(previous.data);
    const status = previous.remote ? "conflict" : !account ? "local" :
      previous.status === "loading" || previous.status === "offline" ? previous.status : "pending";
    current.current = { ...previous, data, dirty: Boolean(account), status };
    write(key, data);
    if (account) write(syncKey, { revision: previous.revision, dirty: true });
    setState(current.current);
    if (account && !previous.remote) schedule.current();
  }

  function resolve(useAccount) {
    const { data, remote } = current.current;
    const history = mergeHistory(data.history, remote.data.history);
    const combined = { round: useAccount ? remote.data.round : data.round, history };
    current.current = { data: combined, revision: remote.revision, dirty: true, status: "pending", remote: null };
    write(key, combined);
    write(syncKey, { revision: remote.revision, dirty: true });
    setState(current.current);
    schedule.current(0);
  }

  return { data: state.data, status: state.status, setData, resolve, retry: () => schedule.current(0) };
}
