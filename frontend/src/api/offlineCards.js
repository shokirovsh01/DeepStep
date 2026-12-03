import { api } from "./client";

const cachePrefix = "deepstep-card-cache:";
const whoKey = "deepstep-last-profile";
const zone = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Yekaterinburg", year: "numeric", month: "2-digit", day: "2-digit",
});

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}

function remove(key) {
  try { localStorage.removeItem(key); } catch { /* The app can still run with storage disabled. */ }
}

export function cacheProfile(profile) {
  write(whoKey, { id: profile.id, username: profile.username, xp: profile.xp, language: profile.language });
}

export function offlineProfile() {
  const cached = read(whoKey);
  return cached?.username ? { ...cached, offline: true } : null;
}

export function forgetOfflineProfile(username) {
  remove(whoKey);
  if (username) remove(cachePrefix + username);
}

function dateKey() {
  const parts = Object.fromEntries(zone.formatToParts(new Date()).map(({ type, value }) => [type, value]));
  return [parts.year, parts.month, parts.day].join("-");
}

function dayAfter(date, offset) {
  const day = new Date(date + "T00:00:00Z");
  day.setUTCDate(day.getUTCDate() + offset);
  return day.toISOString().slice(0, 10);
}

export function offlineCards(username) {
  const saved = read(cachePrefix + username);
  if (!saved?.items) return null;
  const date = dateKey();
  return { date, items: saved.items, due: saved.items.filter((item) => item.due_on <= date).length };
}

export function rememberCards(username, data) {
  const key = cachePrefix + username;
  const saved = read(key);
  write(key, { items: data.items, pending: saved?.pending || [] });
}

export function queuedReview(username, id, remembered) {
  const key = cachePrefix + username;
  const saved = read(key);
  const card = saved?.items.find((item) => item.id === id);
  const date = dateKey();
  if (!card || card.due_on > date) return null;
  const intervals = [1,3,7,14,30];
  const level = Math.min(intervals.length - 1, card.level || 0);
  const items = saved.items.map((item) => item.id === id ? {
    ...item, due_on: dayAfter(date, remembered ? intervals[level] : 1),
    level: remembered ? Math.min(level + 1, intervals.length - 1) : 0,
  } : item);
  const pending = [...(saved.pending || []), { id, remembered, reviewed_on: date }];
  return write(key, { items, pending }) ? offlineCards(username) : null;
}

const running = new Map();

export async function syncReviews(username) {
  if (running.has(username)) return running.get(username);
  const operation = sendReviews(username);
  running.set(username, operation);
  try { return await operation; } finally { running.delete(username); }
}

async function sendReviews(username) {
  const key = cachePrefix + username;
  let saved = read(key);
  while (saved?.pending?.length) {
    const [first, ...rest] = saved.pending;
    const { id, remembered, reviewed_on } = first;
    try {
      await api("/practice/review-cards/" + id + "/", { method: "PATCH", body: { remembered, reviewed_on } });
    } catch (error) {
      if (![400, 404].includes(error.status)) throw error;
    }
    saved = read(key);
    if (!saved) return;
    const pending = saved.pending?.[0]?.id === id && saved.pending[0]?.reviewed_on === reviewed_on ? saved.pending.slice(1) : rest;
    if (!write(key, { ...saved, pending })) return;
    saved = read(key);
  }
}
