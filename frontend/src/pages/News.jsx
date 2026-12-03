import { useEffect, useState } from "react";
import { api } from "../api/client";
import { useI18n } from "../context/useI18n";
import PageIntro from "../components/PageIntro";

export default function News() {
  const { t } = useI18n();
  const [articles, setArticles] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/news/")
      .then((data) => {
        setArticles(data);
        setLoaded(true);
      })
      .catch((err) => setError(err.message));
  }, []);

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <PageIntro title={t("news.title")} description={t("shell.newsIntro")} tone="green" mark="↻" />

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/50 text-xs text-rose-600 dark:text-rose-400 font-medium">
          {error}
        </div>
      )}

      <div className="space-y-4">
        {articles.map((article) => (
          <article
            key={article.id}
            className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 shadow-xs space-y-3 hover:border-indigo-500/40 transition-colors"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <h2 className="font-bold text-lg text-slate-900 dark:text-slate-100">{article.title}</h2>
              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 text-[11px] font-medium">
                {t("news.updated")}: {new Date(article.created_at).toLocaleDateString()}
              </span>
            </div>
            <p className="text-xs sm:text-sm whitespace-pre-wrap text-slate-600 dark:text-slate-300 leading-relaxed">
              {article.content}
            </p>
          </article>
        ))}

        {!articles.length && loaded && !error && (
          <div className="py-12 text-center rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 text-slate-500">
            <svg className="w-10 h-10 mx-auto text-slate-400 mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M19 20H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 01-2-2V7m2 13a2 2 0 002-2V9a2 2 0 00-2-2h-2m-4-3H9M7 16h6M7 8h6v4H7V8z" />
            </svg>
            <p className="text-xs">{t("news.empty")}</p>
          </div>
        )}
      </div>
    </div>
  );
}
