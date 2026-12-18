import {useFiles} from "./useFiles";
import {FileDock} from "./FileDock";
import Versions from "./Versions.jsx";
import {useVersions} from "./useVersions";
import QuickDocs from "./QuickDocs";
import CodeInput from "./CodeInput";
import {PairStudio} from "../components/PairStudio";
import Studio from "./Studio";
import SqlSandbox from "./SqlSandbox";
import { useState } from "react";
import LearningIcon from "../components/LearningIcon";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";

import { runBrowserWorker } from "../sandbox/browserWorker";
import javascriptWorker from "../sandbox/javascriptWorker.js?raw";

const languages = [
  { id: "python", name: "Python", sample: 'print("Hello from Python!")' },
  { id: "javascript", name: "JavaScript", sample: 'console.log("Hello from JavaScript!");' },
  { id: "cpp", name: "C++", sample: '#include <iostream>\n\nint main() {\n    std::cout << "Hello from C++!\\n";\n}' },
  { id: "rust", name: "Rust", sample: 'fn main() {\n    println!("Hello from Rust!");\n}' },
  { id: "go", name: "Go", sample: 'package main\n\nimport "fmt"\n\nfunc main() {\n    fmt.Println("Hello from Go!")\n}' },
];

export default function Sandbox(){
  const {user,loading}=useAuth();
  if(loading)return <p role="status">Открываю песочницу…</p>;
  return <Workspace key={user?"user:"+user.username:"guest"}/>;
}

function Workspace() {
  const { user, loading } = useAuth();
  const { lang, t } = useI18n();
  const [mode,setMode]=useState(()=>location.hash==="#web"?"web":"code");
  const sql=mode==="sql";
  const [language, setLanguage] = useState(languages[0]);
  const account = "ds-files:v1:" + (user ? "user:"+user.username : "guest") + ":";
  const work = {
    python:useFiles(account+"python",languages[0]),
    javascript:useFiles(account+"javascript",languages[1]),
    cpp:useFiles(account+"cpp",languages[2]),
    rust:useFiles(account+"rust",languages[3]),
    go:useFiles(account+"go",languages[4]),
  }[language.id];
  const history=useVersions(account+language.id);
  const code=work.file.code;
  function setCode(value){
    work.update({...work.state,files:work.state.files.map(f=>f===work.file?{...f,code:value}:f)});
  }
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [running, setRunning] = useState(false);

  function chooseLanguage(next) {
    setMode("code");
    if(mode!=="code" && language.id===next.id)return;
    setLanguage(next);

    setResult(null);
    setError("");
  }

  function editCode(event) {
    setCode(event.target.value);
    setResult(null);
    setError("");
  }

  async function run() {
    let outcome;
    function display(value){outcome=value;setResult(value)}
    setRunning(true);
    setResult(null);
    setError("");
    try {
      const project = work.state.files.length > 1 && ["python","javascript"].includes(language.id);
      const body = { language: language.id, code, locale: lang, browser_project:project };
      const checked = await api("/sandbox/run/", { method: "POST", body });
      if (checked.mode !== "local" || checked.status !== (project ? "project_ready" : "syntax_ok") || !["python", "javascript"].includes(language.id)) {
        display(checked);
        return;
      }

      let execution;
      try {
        if (language.id === "python") {
          const { runBrowserPython } = await import("../sandbox/pythonBrowser");
          execution = await runBrowserPython(code,work.state.files,work.file.name);
        } else {
          let graph;
          if(project){
            const {moduleGraph}=await import("../sandbox/moduleGraph");
            try { graph=await moduleGraph(work.state.files,work.file.name); }
            catch(err){display({mode:"browser",status:"error",stderr:err.message,stdout:"",localHint:true,hint:"Проверь путь, имя файла и цепочку импортов."});return}
          }
          execution = await runBrowserWorker("JavaScript runtime", javascriptWorker, { code,graph });
        }
      } catch {
        outcome={status:"unavailable",stderr:t("sandbox.browserUnavailable")};setError(outcome.stderr);
        return;
      }

      display(execution);
      if (!project && execution.status === "error" && execution.stderr) {
        try {
          const feedback = await api("/sandbox/run/", {
            method: "POST",
            body: { ...body, runtime_error: execution.stderr.slice(0, 4000) },
          });
          setResult({ ...execution, hint: feedback.hint });
        } catch {
          // Keep the execution output if the mentor request fails.
        }
      }
    } catch (err) {
      outcome={status:"error",stderr:err.message};
      setError(
        err.data?.code === "sandbox_unavailable" ? t("sandbox.unavailable") : err.message
      );
    } finally {
      setRunning(false);
      if(outcome)history.record(work.state.files,work.file.name,t("sandbox."+outcome.status),
        [outcome.stdout,outcome.stderr].filter(Boolean).join("\n"));
    }
  }

  const status = running ? "running" : error ? "requestError" : result?.status || "ready";
  const showDiagnostics = result?.stderr || result?.status === "timeout";
  const showHint = status === "error" || status === "timeout";
  const localResult = status === "syntax_ok" || status === "execution_disabled";
  const hasLocalHint = result?.localHint || !result?.hint && result?.diagnostic === "undefined_name";

  return (
    <div className="mx-auto max-w-6xl ds-studio">
      <header className="ds-heading">
        <LearningIcon name="web"/>
        <div><small>{t("sandbox.title")}</small><h1>DeepStep Studio</h1>
        <p>{mode==="code"?work.file.name:sql?"SQL":"HTML / CSS / JS"}</p></div>
        {mode==="code"&&user&&<button type="button" className="gradient-btn" onClick={run} disabled={running||loading||!code.trim()}>▶ {t(running?"sandbox.running":"sandbox.run")}</button>}
      </header>
      {user&&<><div className="tool-entry"><Link to="/career#interview"><LearningIcon name="learningPath" bare/>Техническое собеседование<LearningIcon name="arrow" bare/></Link></div><PairStudio username={user.username}/></>}
      <div className="choice-pills" aria-label={t("sandbox.language")}>
        {languages.map((option) => (
          <button
            key={option.id}
            onClick={() => chooseLanguage(option)}
            disabled={running}
            aria-pressed={mode==="code" && option.id === language.id}
            className="choice-pill lang-entry"
          >
            <LearningIcon name={({Python:"python",JavaScript:"javascript","C++":"geometry",Rust:"workshop",Go:"logic"})[option.name]||"web"} bare/>{option.name}
          </button>
        ))}
        <button className="choice-pill lang-entry" disabled={running} aria-pressed={sql} onClick={()=>setMode("sql")}><LearningIcon name="database" bare/>SQL</button>
        <button className="choice-pill lang-entry" disabled={running||loading} aria-pressed={mode==="web"} onClick={()=>setMode("web")}><LearningIcon name="web" bare/>HTML / CSS / JS</button>
      </div>
      <div hidden={!sql}><SqlSandbox key={user?.username} visible={sql}/></div>
      {mode==="web"&&!loading&&<Studio key={user?.username} storage={"ds-studio:"+(user?.username||":guest")}/>}
      <div hidden={mode!=="code"}>
      <Versions key={language.id} history={history} files={work.state.files} active={work.file.name}
        busy={running} lang={language.id} visible={mode==="code"} limit={16000}
        replace={value=>{setCode(value);setResult(null);setError("")}}
        restore={({files,active})=>{work.update({files,active,tabs:[active]});setResult(null);setError("")}}/>
      <details className="ds-dock"><summary>Файлы · {work.file.name}</summary>
      <FileDock {...work} lang={language.id} running={running} change={next=>{
        if(next.active!==work.state.active){setResult(null);setError("")}
        work.update(next);
      }}/>
      </details>
      <div className="grid gap-5 lg:grid-cols-2 ds-editors">
        <div className="overflow-hidden rounded-2xl border border-slate-700 bg-slate-950 text-slate-100">
          <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
            <label htmlFor="sandbox-code" className="text-sm font-semibold">
              {t("sandbox.editor")} · {language.name}
            </label>
            <button
              onClick={() => {
                if(code===language.sample || confirm("Заменить содержимое «"+work.file.name+"» примером?")){
                  setCode(language.sample);setError("");setResult(null);
                }
              }}
              disabled={running}
              className="rounded-lg px-2 py-1 text-xs text-slate-300 hover:bg-slate-800"
            >
              {t("sandbox.reset")}
            </button>
          </div>
          {user && <div className="tool-entry editor-link"><Link to="/career" state={{source:code,language:language.name,owner:user.username}}><LearningIcon name="assistant" bare/>Проверка кода с Луми<LearningIcon name="arrow" bare/></Link></div>}
          <CodeInput key={language.id+":"+work.file.name} lang={language.id}
            onKeyDown={e=>{
              if((e.ctrlKey||e.metaKey)&&e.key==="Enter"&&!running&&user&&code.trim()){
                e.preventDefault();run();
              }
            }}
            id="sandbox-code"
            value={code}
            onChange={editCode}
            readOnly={running}
            spellCheck={false}
            maxLength={16000}
            rows={16}
            className="block w-full resize-y bg-transparent p-5 font-mono text-sm leading-relaxed outline-indigo-500"
          />
          <div className="flex items-center justify-end border-t border-slate-800 px-5 py-4">
            {!user && !loading ? (
              <Link className="text-sm font-semibold text-indigo-300 underline" to="/login">
                {t("sandbox.signIn")}
              </Link>
            ) : (
              <button
                onClick={run}
                disabled={running || loading || !code.trim()}
                className="gradient-btn rounded-xl px-5 py-2 text-sm disabled:opacity-50"
              >
                {t(running ? "sandbox.running" : "sandbox.run")}
              </button>
            )}
          </div>
        </div>

        <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" aria-live="polite">
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <h2 className="text-sm font-semibold">{t("sandbox.output")}</h2>
            <span className={status === "success" || status === "syntax_ok"
              ? "text-xs font-semibold text-emerald-700 dark:text-emerald-300"
              : "text-xs font-semibold text-slate-600 dark:text-slate-300"}>
              {t("sandbox." + status)}
            </span>
          </div>
          <div className="space-y-4 p-5">
            {error && <p role="alert" className="text-sm text-rose-600 dark:text-rose-300">{error}</p>}
            {localResult ? (
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {t(status === "syntax_ok" ? "sandbox.syntaxOnly" : "sandbox.needsDocker")}
              </p>
            ) : result?.mode !== "local" && (
              <pre className="max-h-48 min-h-24 overflow-auto rounded-xl bg-slate-950 p-4 font-mono text-sm text-slate-200">
                {result?.stdout || (result ? t("sandbox.emptyOutput") : t("sandbox.outputPlaceholder"))}
              </pre>
            )}
            {showDiagnostics && (
              <div>
                <h3 className="mb-2 text-sm font-semibold">{t("sandbox.diagnostics")}</h3>
                <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-rose-50 p-4 text-xs text-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
                  {result.stderr || t("sandbox.timeout")}
                </pre>
              </div>
            )}
            {showHint && (
              <div className="rounded-xl bg-indigo-50 p-4 dark:bg-indigo-950/50">
                <h3 className="mb-1 text-sm font-semibold">
                  {t(hasLocalHint ? "sandbox.fix" : "sandbox.mentor")}
                </h3>
                <p className="whitespace-pre-wrap break-words text-sm text-slate-700 dark:text-slate-200">
                  {result.hint || t(hasLocalHint ? "sandbox.defineName" : "sandbox.noHint")}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
      </div>
      <QuickDocs key={mode==="code"?language.id:mode} lang={mode==="code"?language.id:mode} storage={"ds-snippets:"+account+(mode==="code"?language.id:mode)}/>
      <small>Подсказки · Ctrl + Пробел · ↑ ↓ выбор · Enter или Tab вставить · Esc закрыть · Ctrl + Enter запуск</small>
      <details><summary>{t("sandbox.language")}</summary><p>{t("sandbox.description")}</p></details>

      <div className="tool-entry"><Link to="/dev-lab"><LearningIcon name="javascript" bare/>{t("nav.devLab")}<LearningIcon name="arrow" bare/></Link><Link to="/pro-lab"><LearningIcon name="javascript" bare/>Программирование PRO<LearningIcon name="arrow" bare/></Link></div>
    </div>
  );
}
