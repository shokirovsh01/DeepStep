import { useCallback, useEffect, useMemo, useState } from "react";
import { getMessages } from "../i18n/messages";
import { I18nContext } from "./i18nContext";
import { useAuth } from "./useAuth";

function readInitialLang() {
  return localStorage.getItem("lang") || "ru";
}

export function I18nProvider({ children }) {
  const { user } = useAuth() || {};
  const userLang = user?.language;
  const [lang, setLangState] = useState(readInitialLang);
  const [syncedUserLang, setSyncedUserLang] = useState(null);

  if (userLang && userLang !== syncedUserLang) {
    setSyncedUserLang(userLang);
    if (userLang !== lang) {
      localStorage.setItem("lang", userLang);
      setLangState(userLang);
    }
  }

  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  const setLang = useCallback((next) => {
    localStorage.setItem("lang", next);
    setLangState(next);
  }, []);

  const t = useCallback(
    (key) => {
      const messages = getMessages(lang);
      return messages[key] ?? getMessages("ru")[key] ?? key;
    },
    [lang],
  );

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
