import { useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../context/useAuth";
import { useI18n } from "../context/useI18n";
import PageIntro from "../components/PageIntro";
import { runBrowserWorker } from "../sandbox/browserWorker";
import javascriptWorker from "../sandbox/javascriptWorker.js?raw";

const languages = [
  { id: "python", name: "Python", sample: 'print("Hello from Python!")' },
  { id: "javascript", name: "JavaScript", sample: 'console.log("Hello from JavaScript!");' },
  { id: "cpp", name: "C++", sample: '#include <iostream>\n\nint main() {\n    std::cout << "Hello from C++!\\n";\n}' },
  { id: "rust", name: "Rust", sample: 'fn main() {\n    println!("Hello from Rust!");\n}' },
  { id: "go", name: "Go", sample: 'package main\n\nimport "fmt"\n\nfunc main() {\n    fmt.Println("Hello from Go!")\n}' },
];

export default function Sandbox() {
  const { user, loading } = useAuth();
  const { lang, t } = useI18n();
  const [language, setLanguage] = useState(languages[0]);
  const [code, setCode] = useState(language.sample);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [running, setRunning] = useState(false);

  function chooseLanguage(next) {
    setLanguage(next);
    setCode(next.sample);
    setResult(null);
    setError("");
  }

  function editCode(event) {
    setCode(event.target.value);
    setResult(null);
    setError("");
  }

  async function run() {
    setRunning(true);
    setResult(null);
    setError("");
    try {
      const body = { language: language.id, code, locale: lang };
      const checked = await api("/sandbox/run/", { method: "POST", body });
      if (checked.mode !== "local" || checked.status !== "syntax_ok" || !["python", "javascript"].includes(language.id)) {
        setResult(checked);
        return;
      }

      let execution;
      try {
        if (language.id === "python") {
          const { runBrowserPython } = await import("../sandbox/pythonBrowser");
          execution = await runBrowserPython(code);
        } else {
          execution = await runBrowserWorker("JavaScript runtime", javascriptWorker, { code });
        }
      } catch {
        setError(t("sandbox.browserUnavailable"));
        return;
      }

      setResult(execution);
      if (execution.status === "error" && execution.stderr) {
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
      setError(
        err.data?.code === "sandbox_unavailable" ? t("sandbox.unavailable") : err.message
      );
    } finally {
      setRunning(false);
    }
  }

  const status = running ? "running" : error ? "requestError" : result?.status || "ready";
  const showDiagnostics = result?.stderr || result?.status === "timeout";
  const showHint = status === "error" || status === "timeout";
  const localResult = status === "syntax_ok" || status === "execution_disabled";
  const hasLocalHint = !result?.hint && result?.diagnostic === "undefined_name";

  return (
    <section className="mx-auto max-w-6xl space-y-6">
      <PageIntro title={t("sandbox.title")} description={t("sandbox.description")} tone="blue" mark={"</>"} />

      <div className="choice-pills" aria-label={t("sandbox.language")}>
        {languages.map((option) => (
          <button
            key={option.id}
            onClick={() => chooseLanguage(option)}
            disabled={running}
            aria-pressed={option.id === language.id}
            className="choice-pill"
          >
            {option.name}
          </button>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="overflow-hidden rounded-2xl border border-slate-700 bg-slate-950 text-slate-100">
          <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
            <label htmlFor="sandbox-code" className="text-sm font-semibold">
              {t("sandbox.editor")} · {language.name}
            </label>
            <button
              onClick={() => chooseLanguage(language)}
              disabled={running}
              className="rounded-lg px-2 py-1 text-xs text-slate-300 hover:bg-slate-800"
            >
              {t("sandbox.reset")}
            </button>
          </div>
          <textarea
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
    </section>
  );
}
