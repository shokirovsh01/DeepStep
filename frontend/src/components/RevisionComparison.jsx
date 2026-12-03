import { useEffect, useState } from "react";
import { apiFile } from "../api/client";
import { useI18n } from "../context/useI18n";

const tone = {
  fixed: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  open: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  new: "bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200",
  unclear: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  verified: "bg-indigo-100 text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200",
};

export function SolutionPhoto({ file, versionId, path, alt }) {
  const { t } = useI18n();
  const [preview, setPreview] = useState(null);
  const photoPath = path || (versionId ? "/versions/" + versionId + "/photo/" : null);
  const key = file || photoPath;

  useEffect(() => {
    if (!key) return;
    let active = true;
    let url;

    async function loadPhoto() {
      try {
        const image = await (file || apiFile(photoPath));
        if (!active) return;
        url = URL.createObjectURL(image);
        setPreview({ key, url });
      } catch {
        if (active) setPreview({ key, error: true });
      }
    }

    loadPhoto();
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file, photoPath, key]);

  if (!key) return null;
  if (preview?.key !== key) return <p className="text-xs">{t("common.loading")}</p>;
  if (preview.error) return <p className="text-xs text-slate-500">{t("revision.photoError")}</p>;
  return (
    <a href={preview.url} target="_blank" rel="noreferrer" className="block">
      <img src={preview.url} alt={alt || t("study.solutionPhoto")} className="max-h-72 w-full rounded-lg bg-slate-100 object-contain dark:bg-slate-900" />
    </a>
  );
}

export default function RevisionComparison({ before, after, changes }) {
  const { t } = useI18n();

  return (
    <section className="review-enter space-y-4 rounded-xl border border-indigo-200 p-4 dark:border-indigo-900" aria-label={t("revision.compare")}>
      <h3 className="font-semibold">{t("revision.compare")}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        {[["before", before], ["after", after]].map(([label, version]) => (
          <article key={label} className="min-w-0 space-y-2 rounded-lg bg-slate-100 p-3 dark:bg-slate-900">
            <h4 className="text-sm font-semibold">{t("revision." + label)}{version.number ? " · v" + version.number : ""}</h4>
            {version.text && <pre className="whitespace-pre-wrap break-words font-mono text-xs">{version.text}</pre>}
            {version.photo}
            {version.summary && <p className="whitespace-pre-wrap text-xs text-slate-600 dark:text-slate-300">{version.summary}</p>}
          </article>
        ))}
      </div>
      <div className="space-y-2">
        <h4 className="text-sm font-semibold">{t("revision.changes")}</h4>
        {changes === undefined && <p className="text-xs">{t("common.loading")}</p>}
        {changes === null && <p className="text-xs text-slate-600 dark:text-slate-300">{t("revision.noComparison")}</p>}
        {changes?.length === 0 && <p className="text-xs text-slate-600 dark:text-slate-300">{t("revision.noIssues")}</p>}
        {Boolean(changes?.length) && (
          <ul className="space-y-2">
            {changes.map((change) => (
              <li key={change.id} className="space-y-1 rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800">
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className={"rounded-full px-2 py-0.5 font-semibold " + tone[change.status]}>
                    {t("revision." + change.status)}
                  </span>
                  <span className="font-medium">{change.title}</span>
                </div>
                {change.earlier && change.earlier !== change.explanation && (
                  <p className="whitespace-pre-wrap text-slate-600 dark:text-slate-300">{change.earlier}</p>
                )}
                {change.explanation && <p className="whitespace-pre-wrap">{change.explanation}</p>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
