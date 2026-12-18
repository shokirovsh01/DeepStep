import { useEffect, useState } from "react";
import { api, clearTokens, getAccessToken, saveTokens } from "../api/client";
import { cacheProfile, forgetOfflineProfile, offlineProfile, syncReviews } from "../api/offlineCards";
import { AuthContext } from "./authContext";

const AUTH_REQUEST_TIMEOUT = 20000;

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(getAccessToken()));

  useEffect(() => {
    if (!getAccessToken()) return;
    api("/users/me/")
      .then((data) => { cacheProfile(data); setUser(data); })
      .catch((error) => {
        if (error instanceof TypeError || error.status >= 500) setUser(offlineProfile());
        else if (error.status === 401) clearTokens();
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!user?.username) return;
    function reconnect() {
      syncReviews(user.username).catch(() => {});
      if (!user.offline) return;
      api("/users/me/").then((profile) => {
        cacheProfile(profile);
        setUser((current) => current?.username === profile.username ? profile : current);
      }).catch((error) => {
        if (error.status === 401) setUser(null);
      });
    }
    window.addEventListener("online", reconnect);
    return () => window.removeEventListener("online", reconnect);
  }, [user?.username, user?.offline]);

  useEffect(() => {
    if (!user?.username || user.offline) return;
    function pulse() {
      if (document.visibilityState === "visible" && navigator.onLine) {
        api("/users/presence/", { method: "POST", signal: AbortSignal.timeout?.(10000) }).catch(() => {});
      }
    }
    pulse();
    const interval = window.setInterval(pulse, 45000);
    document.addEventListener("visibilitychange", pulse);
    window.addEventListener("online", pulse);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", pulse);
      window.removeEventListener("online", pulse);
    };
  }, [user?.username, user?.offline]);

  async function login(username, password) {
    const data = await api("/auth/token/", {
      method: "POST",
      body: { username, password },
      auth: false,
      signal: AbortSignal.timeout?.(AUTH_REQUEST_TIMEOUT),
    });
    return data.challenge ? data : acceptLogin(data);
  }

  async function acceptLogin(data) {
    saveTokens(data.access, data.refresh);
    try {
      const me = await api("/users/me/", { signal: AbortSignal.timeout?.(AUTH_REQUEST_TIMEOUT) });
      cacheProfile(me);
      setUser(me);
      return me;
    } catch (error) {
      clearTokens();
      throw error;
    }
  }

  async function register(username, email, password) {
    await api("/auth/register/", {
      method: "POST",
      body: { username, email, password },
      auth: false,
      signal: AbortSignal.timeout?.(AUTH_REQUEST_TIMEOUT),
    });
    return login(username, password);
  }

  function logout() {
    if(getAccessToken()) api("/security/",{method:"POST",body:{action:"logout"}}).catch(()=>{});
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.getRegistration("/").then(reg=>reg?.pushManager?.getSubscription())
        .then(sub=>sub?.unsubscribe()).catch(()=>{});
    }
    forgetOfflineProfile(user?.username);
    clearTokens();
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, setUser, loading, login, register, logout, acceptLogin }}>
      {children}
    </AuthContext.Provider>
  );
}
