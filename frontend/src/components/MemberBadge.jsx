import { mediaUrl } from "../api/client";
import { useI18n } from "../context/useI18n";

export function MemberAvatar({ member, className = "" }) {
  return member.avatar ? (
    <img src={mediaUrl(member.avatar)} alt="" className={"shrink-0 rounded-full object-cover " + className} />
  ) : (
    <span aria-hidden="true" className={"grid shrink-0 place-items-center rounded-full bg-teal-100 font-bold text-teal-900 dark:bg-teal-950 dark:text-teal-200 " + className}>
      {member.username.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function TitleBadge({ title }) {
  const { t } = useI18n();
  if (!title) return null;
  return <span className={"member-title member-title-" + title.tier}>
    {title.symbol && <span aria-hidden="true" className="mr-1 text-base leading-none">{title.symbol}</span>}
    {t("titles." + title.code)}
  </span>;
}
