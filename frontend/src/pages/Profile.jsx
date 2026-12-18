import {PlanCard} from "./PlanTools";
import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { TitleBadge } from "../components/MemberBadge";
import { api, mediaUrl } from "../api/client";
import { useAuth } from "../context/useAuth";
import TelegramConnection from "../components/TelegramConnection";
import { useI18n } from "../context/useI18n";
import { LANGUAGES } from "../i18n/messages";
import Dropdown from "../components/Dropdown";
import Security from "../components/Security";
import SocialButtons from "../components/SocialButtons";
import LearningIcon from "../components/LearningIcon";

const THEMES = [
  { value: "light", key: "profile.themeLight" },
  { value: "dark", key: "profile.themeDark" },
  { value: "system", key: "profile.themeSystem" },
];

const BLANK_AVATAR =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 24 24' stroke-width='1.5' stroke='%2394a3b8'%3E%3Cpath stroke-linecap='round' stroke-linejoin='round' d='M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z' /%3E%3C/svg%3E";

function ProfileForm({ user, onSaved }) {
  const { t } = useI18n();
  const [bio, setBio] = useState(user.bio || "");
  const [showBio, setShowBio] = useState(Boolean(user.show_bio));
  const [language, setLanguage] = useState(user.language || "ru");
  const [theme, setTheme] = useState(user.theme || "system");
  const [avatar, setAvatar] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState(
    user.avatar ? mediaUrl(user.avatar) : BLANK_AVATAR,
  );
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  function handleAvatarChange(event) {
    const file = event.target.files?.[0] || null;
    setAvatar(file);
    if (file) {
      const reader = new FileReader();
      reader.onload = () => setAvatarPreview(reader.result);
      reader.readAsDataURL(file);
    } else {
      setAvatarPreview(user.avatar ? mediaUrl(user.avatar) : BLANK_AVATAR);
    }
  }

  function clearAvatar() {
    setAvatar(null);
    setAvatarPreview(user.avatar ? mediaUrl(user.avatar) : BLANK_AVATAR);
  }

  async function handleSave(event) {
    event.preventDefault();
    setMessage("");
    setError("");
    setSaving(true);
    try {
      let data;
      if (avatar) {
        const form = new FormData();
        form.append("bio", bio);
        form.append("show_bio", String(showBio));
        form.append("language", language);
        form.append("theme", theme);
        form.append("avatar", avatar);
        data = await api("/users/me/", { method: "PATCH", body: form });
      } else {
        data = await api("/users/me/", {
          method: "PATCH",
          body: { bio, show_bio: showBio, language, theme },
        });
      }
      onSaved(data);
      setAvatar(null);
      setAvatarPreview(data.avatar ? mediaUrl(data.avatar) : BLANK_AVATAR);
      setMessage(t("common.saved"));
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSave}
      className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 shadow-xs space-y-6"
    >
      <h2 className="font-bold text-base text-slate-900 dark:text-slate-100 pb-3 border-b border-slate-100 dark:border-slate-800">
        {t("shell.profileSettings")}
      </h2>

      {/* Avatar Upload Widget */}
      <div className="flex flex-col sm:flex-row items-center gap-5">
        <div className="relative group shrink-0">
          <img
            src={avatarPreview}
            alt={t("profile.avatar")}
            className="w-20 h-20 rounded-full object-cover ring-4 ring-indigo-500/20 bg-slate-100 dark:bg-slate-800"
          />
          <label className="absolute inset-0 rounded-full bg-slate-900/60 opacity-0 group-hover:opacity-100 flex items-center justify-center cursor-pointer transition-opacity">
            <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
            </svg>
            <input
              type="file"
              accept="image/*"
              onChange={handleAvatarChange}
              className="hidden"
            />
          </label>
        </div>

        <div className="space-y-1 text-center sm:text-left">
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            {t("profile.avatarUpload")}
          </label>
          <div className="flex items-center gap-2 justify-center sm:justify-start">
            <label className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-xs font-medium text-slate-700 dark:text-slate-300 hover:border-indigo-400 cursor-pointer transition-colors">
              {t("shell.chooseFile")}
              <input
                type="file"
                accept="image/*"
                onChange={handleAvatarChange}
                className="hidden"
              />
            </label>
            {avatar && (
              <button
                type="button"
                onClick={clearAvatar}
                className="text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline"
              >
                {t("notes.cancel")}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Bio Field */}
      <div className="space-y-2">
        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
          {t("profile.bio")}
        </label>
        <textarea
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          rows={3}
          placeholder={t("profile.bioPlaceholder")}
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
        />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={showBio} onChange={(event) => setShowBio(event.target.checked)} />
          {t("profile.showBio")}
        </label>
      </div>

      {/* Language & Theme Selects */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            {t("profile.language")}
          </label>
          <Dropdown
            label={t("profile.language")}
            value={language}
            onChange={setLanguage}
            options={LANGUAGES.map((item) => ({ ...item, badge: item.value.toUpperCase() }))}
            className="select-fill"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            {t("profile.theme")}
          </label>
          <Dropdown
            label={t("profile.theme")}
            value={theme}
            onChange={setTheme}
            options={THEMES.map((item) => ({ value: item.value, label: t(item.key) }))}
            className="select-fill"
          />
        </div>
      </div>

      {message && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/60 dark:border-emerald-900/40 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
          {message}
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200/60 dark:border-rose-900/40 text-xs text-rose-600 dark:text-rose-400 font-medium">
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={saving}
        className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md shadow-indigo-500/20 active:scale-[0.99] transition-all disabled:opacity-50"
      >
        {saving ? t("common.saving") : t("common.save")}
      </button>
    </form>
  );
}

export default function Profile() {
  const { user, setUser, loading } = useAuth();
  const { t } = useI18n();

  if (loading) return <p className="text-slate-500 py-8 text-center">{t("common.loading")}</p>;
  if (!user) return <Navigate to="/login" replace />;

  const avatarSrc = user.avatar ? mediaUrl(user.avatar) : BLANK_AVATAR;

  return (
    <div className="ds-account max-w-2xl mx-auto space-y-6">
      <Security/>
      <SocialButtons link/>

      {/* User Header Stats Card */}
      <div className="live33 p-6 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-900 to-indigo-950 text-white shadow-xl shadow-slate-950/10 flex flex-col sm:flex-row items-center gap-5">
        <img
          src={avatarSrc}
          alt={user.username}
          className="portrait33 w-20 h-20 rounded-full object-cover ring-4 ring-indigo-500/40 bg-slate-800"
        />
        <div className="space-y-1 text-center sm:text-left flex-1">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
            <div><small>{t("profile.title")}</small><h1>{user.username}</h1></div>
            <div className="flex flex-wrap gap-1"><TitleBadge title={user.title} /><TitleBadge title={user.badge} /></div>
            <span className="ds-level">
              ★ {user.xp} XP
              <span className="xp33"><span style={{width:(user.xp%100)+"%"}}/></span>
              <small>{user.xp%100} / 100 XP</small>
            </span>
          </div>
          {user.email && <p className="text-xs text-slate-300">{user.email}</p>}
          <p className="text-[11px] text-slate-400">
            {t("profile.registered")}: {new Date(user.created_at).toLocaleDateString()}
          </p>
        </div>
      </div>

      <nav className="ds-links">
        <Link to="/personal#design" ><LearningIcon name="art" bare/>Оформление профиля</Link>
        <Link to={"/profiles/" + encodeURIComponent(user.username)} ><LearningIcon name="peerReview" bare/>{t("publicProfile.viewMine")}</Link>
        <Link to="/title-cases" ><LearningIcon name="shared" bare/>{t("nav.title-cases")}</Link>
        <Link to="/achievements" ><LearningIcon name="leaderboard" bare/>{t("achievement.gallery")}</Link>
        <Link to="/statistics" ><LearningIcon name="progress" bare/>{t("nav.statistics")}</Link>
        <Link to="/career" ><LearningIcon name="university" bare/>{t("nav.career")}</Link>
      </nav>
      <PlanCard key={"plan"+user.username}/>
      <ProfileForm key={user.id} user={user} onSaved={setUser} />
      <TelegramConnection key={user.id} />
    </div>
  );
}
