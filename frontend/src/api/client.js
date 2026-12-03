const isLocalDev = import.meta.env.DEV && ["localhost", "127.0.0.1"].includes(window.location.hostname);
const BASE_URL = window.deepStepApiBase || import.meta.env.VITE_API_BASE_URL ||
  (isLocalDev ? "http://localhost:8000/api/v1" : "/api/v1");

export function getAccessToken() {
  return localStorage.getItem("access_token");
}

export function mediaUrl(path) {
  if (!path) return "";
  if (/^https?:\/\//.test(path)) {
    const url = new URL(path);
    if (!window.deepStepAndroid || !["127.0.0.1", "localhost"].includes(url.hostname) || !url.pathname.startsWith("/media/")) return path;
    path = url.pathname + url.search;
  }
  const origin = BASE_URL.replace(/\/api\/v1\/?$/, "");
  return origin + (path.startsWith("/") ? path : `/${path}`);
}

export function getRefreshToken() {
  return localStorage.getItem("refresh_token");
}

export function saveTokens(access, refresh) {
  localStorage.setItem("access_token", access);
  if (refresh) localStorage.setItem("refresh_token", refresh);
}

export function clearTokens() {
  localStorage.removeItem("access_token");
  localStorage.removeItem("refresh_token");
}

export class ApiError extends Error {
  constructor(status, data) {
    const detail =
      (data && (data.detail || data.message)) ||
      (typeof data === "string" ? data : null) ||
      `HTTP ${status}`;
    super(detail);
    this.status = status;
    this.data = data;
  }
}

async function tryRefresh() {
  const refresh = getRefreshToken();
  if (!refresh) return false;

  try {
    const res = await fetch(`${BASE_URL}/auth/token/refresh/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh }),
    });
    if (!res.ok) return false;
    const data = await res.json();
    saveTokens(data.access);
    return true;
  } catch {
    return false;
  }
}

async function request(path, options) {
  const { method = "GET", body, auth = true, headers = {}, signal } = options || {};
  const finalHeaders = { ...headers };

  if (body && !(body instanceof FormData)) {
    finalHeaders["Content-Type"] = "application/json";
  }
  if (auth) {
    const token = getAccessToken();
    if (token) finalHeaders["Authorization"] = `Bearer ${token}`;
  }

  return fetch(`${BASE_URL}${path}`, {
    method,
    headers: finalHeaders,
    signal,
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  });
}

async function parseResponse(res) {
  if (res.status === 204) return null;

  let data = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = res.headers.get("content-type")?.includes("text/html") || /^\s*</.test(text) ? null : text;
    }
  }

  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

async function authenticatedRequest(path, options) {
  let res = await request(path, options);

  const isAuthPath = path.startsWith("/auth/");
  if (res.status === 401 && options.auth !== false && !isAuthPath) {
    const refreshed = await tryRefresh();
    if (refreshed) {
      res = await request(path, options);
    } else {
      clearTokens();
      throw new ApiError(401, { detail: "Сессия истекла, войдите заново" });
    }
  }

  return res;
}

export async function api(path, options = {}) {
  return parseResponse(await authenticatedRequest(path, options));
}

export async function apiFile(path) {
  const response = await authenticatedRequest(path, {});
  if (!response.ok) await parseResponse(response);
  return response.blob();
}
