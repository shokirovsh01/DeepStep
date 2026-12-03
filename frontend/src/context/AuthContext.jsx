import { useEffect, useState } from "react";
import { api, clearTokens, getAccessToken, saveTokens } from "../api/client";
import { cacheProfile, forgetOfflineProfile, offlineProfile, syncReviews } from "../api/offlineCards";
import { AuthContext } from "./authContext";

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

  async function login(username, password) {
    const data = await api("/auth/token/", {
      method: "POST",
      body: { username, password },
      auth: false,
      signal: AbortSignal.timeout?.(10000),
    });
    saveTokens(data.access, data.refresh);
    try {
      const me = await api("/users/me/", { signal: AbortSignal.timeout?.(10000) });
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
      signal: AbortSignal.timeout?.(10000),
    });
    return login(username, password);
  }

  function logout() {
    forgetOfflineProfile(user?.username);
    clearTokens();
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, setUser, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
