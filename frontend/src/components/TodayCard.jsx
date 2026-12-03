import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api/client";
import { useAuth } from "../context/useAuth";

export default function TodayCard({ only }) {
  const { user } = useAuth();
  const username = user?.username;
  const [loaded, setLoaded] = useState(null);
  useEffect(() => {
    if (!username) return;
    let active = true;
    api("/practice/today/").then((data) => { if (active) setLoaded({ username, data }); }).catch(() => {});
    return () => { active = false; };
  }, [username]);
  if (!loaded || loaded.username !== username) return null;
  const { action, count, topic } = loaded.data;
  if (only && action !== only) return null;
  const choices = {
    cards: ["/review-cards", `Карточек к повторению ${count}. Начни с темы «${topic}».`, "К повторению"],
    plan: ["/study-plan", `По плану на сегодня «${topic}».`, "Открыть план"],
    daily: ["/daily", "Три вопроса по выбранному предмету.", "Открыть задание дня"],
    mistakes: ["/study-journal", `В тесте по теме «${topic}» остались ошибки.`, "Повторить ошибки"],
    lesson: ["/learning-paths", "Выбери тему и попробуй задачу с подсказками.", "Открыть учебные маршруты"],
  };
  const [path, description, label] = choices[action];
  return <section className="desk-progress space-y-2">
    <h2>{only === "cards" ? "Пора повторить карточки" : "Что делать сегодня"}</h2><p className="text-sm">{description}</p>
    <Link to={path} className="choice-pill inline-flex">{label} →</Link>
  </section>;
}
