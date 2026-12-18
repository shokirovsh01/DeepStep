import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";
import {SecondStep} from "../components/Security";
import SocialButtons from "../components/SocialButtons";
import PageIntro from "../components/PageIntro";

export default function Login() {
  const [challenge,ask]=useState(null);
  const { login, register, acceptLogin } = useAuth();
  const { t,lang } = useI18n();
  const [visible,reveal]=useState(false);
  const toggle=lang==="en"?"Show password":lang==="tg"?"Нишон додани рамз":"Показать пароль";
  const navigate = useNavigate();
  const { state, search } = useLocation();

  const [mode, setMode] = useState(() => new URLSearchParams(search).get("mode") === "register" ? "register" : "login");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState([]);
  const [connectionError, setConnectionError] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  function finish(){
    const next=state?.next;
      navigate(typeof next === "string" && (/^\/(?:expeditions|daily|ai-quiz|bookmarks|learning-goal|exam|shared-quizzes|study-plan|study-journal|homework|vocabulary|my-search|notes-quiz|review-sheet|peer-review|live-quiz(?:\/[0-9a-f]{8})?|review-cards|my-work|assistant|statistics|groups(?:\/[0-9a-f-]{36})?|practice\/[0-9a-f-]{36}|games\/duel(?:\/[0-9a-f-]{36})?|games\/chess\/(?:online|[0-9a-f-]{36}))$/i).test(next) ? next : "/");
  }
  if(challenge)return <SecondStep challenge={challenge} cancel={()=>ask(null)} done={async data=>{await acceptLogin(data);finish()}}/>;
  async function handleSubmit(event) {
    event.preventDefault();
    setError([]);
    setConnectionError(false);
    setSubmitting(true);
    try {
      if (mode === "login") {
        const result=await login(username.trim(), password);
        if(result.challenge){setPassword("");ask(result.challenge);return;}
      } else {
        await register(username.trim(), email.trim(), password);
      }
      finish();
    } catch (err) {
      const unreachable = err instanceof TypeError || ["TimeoutError", "AbortError"].includes(err.name);
      const notConfigured = window.deepStepAndroid && err.status === 503 &&
        window.deepStepApiBase === window.location.origin + "/api/v1";
      const noConnection = unreachable || notConfigured;
      setConnectionError(noConnection);
      if (noConnection || err.status >= 500) {
        setError([t(noConnection && window.deepStepAndroid ? "login.mobileConnection" : "login.serviceError")]);
      } else {
        const fields = ["username", "email", "password"].flatMap((field) => {
          const messages = err.data?.[field];
          return Array.isArray(messages) ? messages.map((message) => t("login." + field) + " — " + message) : [];
        });
        setError(fields.length ? fields : [err.message || t("common.error")]);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="entry74">
      <div className="space-y-4">
        <PageIntro
          title={t(mode === "login" ? "login.titleLogin" : "login.titleRegister")}
          description={t("shell.loginIntro")}
          tone="green"
          mark={<img src={`${import.meta.env.BASE_URL}favicon.svg?v=6`} alt="" className="size-3/4" />}
        />

        {/* Glass Form Card */}
        <div className="glass-panel rounded-3xl p-6 sm:p-8">
          {/* Mode Switcher Tabs */}
          <div className="choice-pills mb-6">
            <button
              type="button"
              onClick={() => {
                reveal(false); setMode("login");
                setError([]);
                setConnectionError(false);
              }}
              className="choice-pill flex-1"
              aria-pressed={mode === "login"}
            >
              {t("login.titleLogin")}
            </button>
            <button
              type="button"
              onClick={() => {
                reveal(false); setMode("register");
                setError([]);
                setConnectionError(false);
              }}
              className="choice-pill flex-1"
              aria-pressed={mode === "register"}
            >
              {t("login.titleRegister")}
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-username" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                {t("login.username")}
              </label>
              <input
                id="login-username"
                name="username"
                autoComplete="username"
                autoCapitalize="none"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                placeholder="username"
                className="w-full px-4 py-3 rounded-xl border border-slate-300 bg-slate-50 text-sm text-slate-950 placeholder-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100 dark:placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all shadow-inner"
              />
            </div>

            {mode === "register" && (
              <div>
                <label htmlFor="login-email" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  {t("login.email")}
                </label>
                <input
                  id="login-email"
                  name="email"
                  autoComplete="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="name@example.com"
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 bg-slate-50 text-sm text-slate-950 placeholder-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100 dark:placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all shadow-inner"
                />
              </div>
            )}

            <div>
              <label htmlFor="login-password" className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                {t("login.password")}
              </label>
              <input
                id="login-password"
                name="password"
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                type={visible?"text":"password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                placeholder="••••••••"
                className="w-full px-4 py-3 rounded-xl border border-slate-300 bg-slate-50 text-sm text-slate-950 placeholder-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100 dark:placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all shadow-inner"
              />
            </div>

            <label className="reveal74"><input type="checkbox" checked={visible} onChange={e=>reveal(e.target.checked)}/>{toggle}</label>
            {mode==="login"&&<Link className="reset-link" to="/reset-password">{lang==="en"?"Forgot password?":lang==="tg"?"Рамзро фаромӯш кардед?":"Забыли пароль?"}</Link>}
            {error.length > 0 && (
              <div role="alert" className="space-y-2 rounded-2xl border border-rose-900/60 bg-rose-950/60 p-3.5 text-xs font-semibold text-rose-300">
                {error.map((message) => <p key={message}>{message}</p>)}
                {connectionError && window.deepStepAndroid && <div className="flex flex-wrap gap-3">
                  <a className="underline" href="/__android/settings">{t("mobile.server")}</a>
                  <a className="underline" href="/offline-preview">{t("login.offlineAccess")}</a>
                </div>}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 px-4 rounded-2xl gradient-btn text-sm tracking-wide mt-2"
            >
              {submitting
                ? t("login.wait")
                : mode === "login"
                  ? t("login.submitLogin")
                  : t("login.submitRegister")}
            </button>
          </form>
      {mode==="login"&&<details className="login-help">
        <summary>{lang==="en"?"Trouble signing in?":lang==="tg"?"Ворид шуда наметавонед?":"Не получается войти?"}</summary>
        <p>{lang==="en"?"Check your username and keyboard layout. If a social account was linked, use that sign-in option. For a lost password, contact your administrator.":lang==="tg"?"Номи корбар ва забони клавиатураро санҷед. Агар ҳисоби дигар пайваст бошад, бо он ворид шавед. Барои барқарор кардани рамз ба маъмур муроҷиат кунед.":"Проверь имя пользователя и раскладку клавиатуры. Если привязывал другой способ входа, выбери его ниже. Для восстановления по почте нажми «Забыли пароль?». Если почта не указана, обратись к администратору."}</p>
      </details>}
      <SocialButtons register={mode === "register"} next={state?.next}/>
        </div>
      </div>
    </div>
  );
}
