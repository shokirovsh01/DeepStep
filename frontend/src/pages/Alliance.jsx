import { useState, useEffect, useRef } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { api } from "../api/client";
import "./economy.css";
import "./alliance.css";

const goods = {
  ore: "Руда",
  ice: "Лёд",
  gem: "Кристалл",
  alloy: "Сплав",
  fuel: "Топливо",
  core: "Ядро",
};
const labels = {
  supplies:"Снабжение",variety:"Разные материалы",research:"Научный прорыв",
  ...goods,
  lab: "Лаборатория",
  dock: "Верфь",
  dish: "Радиотелескоп",
  dust: "Пыль Ориона",
  mirror: "Ледяное зеркало",
  signal: "Сигнал пульсара",
};
const actions = {
  claim_week:"Награда недели",
  deposit: "Вклад",
  build: "Строительство",
  start: "Запуск",
  abort: "Отмена",
  join: "Участие",
  finish: "Открытие",
};
const url = "/clans/alliance/";
const list = (items, m = 1) =>
  Object.entries(items)
    .map(([k, n]) => labels[k] + " × " + n * m)
    .join(" · ");
const enough = (stock, cost) =>
  Object.entries(cost).every(([k, n]) => stock[k] >= n);
function Station({ levels }) {
  return (
    <svg
      className="station47"
      viewBox="0 0 340 165"
      aria-label="Модули базы"
      role="img"
    >
      <ellipse
        cx="170"
        cy="115"
        rx="162"
        ry="43"
        fill="#0a142c"
        stroke="#89baff"
      />
      <ellipse
        cx="170"
        cy="115"
        rx="142"
        ry="32"
        stroke="#477ea8"
        strokeDasharray="4 6"
        fill="none"
      />
      <path
        d="M55 98L170 130 278 98"
        stroke="#56dbdf"
        fill="none"
        strokeWidth="5"
      />
      {["lab", "dock", "dish"].map((k, i) => (
        <g
          key={k}
          transform={
            "translate(" + (58 + i * 112) + " " + (i === 1 ? 124 : 96) + ")"
          }
          opacity={levels[k] ? 1 : 0.38}
        >
          <ellipse rx="44" ry="13" fill="#375589" stroke="#8fffee" />
          {i === 0 ? (
            <path
              d="M-34 0a34 34 0 0 1 68 0Q0 13 -34 0Z M0 -34V6 M-30 -16H30"
              fill="#3183b5"
              stroke="#9dfff1"
            />
          ) : i === 1 ? (
            <path
              d="M-36 0V-46L-16 -56H37V0H20V-29H-19V0Z M-36 -46H20L37 -56M20 -46V-29"
              fill="#6653a8"
              stroke="#e6c4ff"
            />
          ) : (
            <path
              d="M-12 0L0 -35 12 0Z M-35 -18Q8 -5 27 -59Z M-4 -38L-20 -60"
              fill="#ba8e68"
              stroke="#fff2be"
              strokeWidth="3"
            />
          )}
          {[0, 1, 2].map((j) => (
            <circle
              key={j}
              cx={j * 12 - 12}
              cy="11"
              r="3"
              fill={levels[k] > j ? "#94ffe9" : "#141e33"}
            />
          ))}
        </g>
      ))}
    </svg>
  );
}
function Base() {
  const [d, set] = useState(),
    [err, warn] = useState(""),
    [busy, wait] = useState(false),
    [now, time] = useState(0);
  const [key, select] = useState("ore"),
    [qty, amount] = useState(1);
  const pending = useRef();
  async function sync(body) {
    if (pending.current?.write) return;
    const task = { write: !!body };
    pending.current = task;
    if (body) wait(true);
    try {
      const data = await api(
        url,
        body
          ? {
              method: "POST",
              body: { ...body, revision: d.revision, clan: d.clan },
            }
          : {},
      );
      if (pending.current === task) {
        set(data);
        time(data.now);
        warn("");
      }
    } catch (e) {
      if (pending.current === task) {
        if (e.status === 403) set(null);
        warn(
          e.status === 400
            ? e.message
            : "Не удалось обновить базу. Повтори запрос.",
        );
      }
    } finally {
      if (pending.current === task) {
        pending.current = null;
        wait(false);
      }
    }
  }
  useEffect(() => {
    sync();
    const pulse = setInterval(() => time((n) => n + 1), 1000);
    const timer = setInterval(() => {
      if (!document.hidden) sync();
    }, 6000);
    return () => {
      clearInterval(pulse);
      clearInterval(timer);
      pending.current = null;
    };
  }, []);
  const a = d?.active;
  const left = a ? Math.max(0, a.end - now) : 0;
  return (
    <div className="eco45 alliance47">
      <nav>
        <Link to="/universe/map">Карта вселенной</Link>
        <Link to="/clans">← Кланы</Link>
        <Link to="/orbit/economy">Моя экономика</Link>
        <button disabled={busy} onClick={() => sync()}>
          Обновить
        </button>
      </nav>
      {err && (
        <p role="alert" className="notice45">
          {err}
        </p>
      )}
      {!d ? (
        !err && <p>Связь с базой…</p>
      ) : !d.clan ? (
        <section className="mine45">
          <h1>Космические альянсы</h1>
          <p>
            Каждый клан получает общую базу. Создай клан или прими приглашение
            друга.
          </p>
          <Link to="/clans">Открыть кланы →</Link>
        </section>
      ) : (
        <>
          <section className="mine45 base47">
            <div>
              <small>
                АЛЬЯНС · {d.members} УЧ. · {d.owner ? "КАПИТАН" : "ЭКИПАЖ"}
              </small>
              <h1>{d.title}</h1>
              <p>
                Экипаж пополняет склад и проводит исследования. Капитан строит
                модули и запускает миссии.
              </p>
              <Link to="/clans">Управление командой →</Link>
            </div>
            <Station levels={d.levels} />
          </section>
          <h2>Общий склад</h2>
          <div className="stock45">
            {Object.entries(goods).map(([k, label]) => (
              <article key={k} style={{ "--ore": "#8cffe5" }}>
                {label}
                <strong data-stock={k}>{d.stock[k]}</strong>
                <small>У тебя · {d.personal[k]}</small>
              </article>
            ))}
          </div>
          <section>
            <form
              onSubmit={(ev) => {
                ev.preventDefault();
                sync({ op: "deposit", key, qty: +qty });
              }}
            >
              <label>
                Ресурс
                <select value={key} onChange={(ev) => select(ev.target.value)}>
                  {Object.entries(goods).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Количество
                <input
                  type="number"
                  min="1"
                  max={Math.min(9999, d.personal[key])}
                  required
                  value={qty}
                  onChange={(ev) => amount(ev.target.value)}
                />
              </label>
              <button
                disabled={busy || +qty > d.personal[key]}
                className="primary45"
                data-op="deposit"
              >
                Внести на базу
              </button>
            </form>
            <p>
              Взнос остаётся у альянса даже после выхода. Вывод на личный склад
              недоступен. При выходе последнего участника база удаляется.
            </p>
          </section>
          {a && (
            <section className="mine45">
              <small>ИССЛЕДОВАНИЕ · {left} с</small>
              <h2>{labels[a.key]}</h2>
              <p>
                Участники · {a.crew} / {a.need}　 Награда · {list(a.reward)}
              </p>
              <div className="row45">
                {!a.joined && (
                  <button
                    disabled={busy}
                    data-op="join"
                    onClick={() => sync({ op: "join", key: a.key })}
                  >
                    Присоединиться
                  </button>
                )}
                <button
                  className="primary45"
                  disabled={busy || left > 0 || a.crew < a.need}
                  data-op="finish"
                  onClick={() => sync({ op: "finish", key: a.key })}
                >
                  Завершить исследование
                </button>
                {d.owner && (
                  <button
                    disabled={busy}
                    onClick={() => sync({ op: "abort", key: a.key })}
                  >
                    Отменить и вернуть ресурсы
                  </button>
                )}
              </div>
            </section>
          )}
          {d.weekly && <section className="week49">
            <small>ОБНОВЛЕНИЕ · {new Date(d.weekly.end*1000).toLocaleString("ru")}</small>
            <h2>Задания недели</h2>
            <p>Участвует весь альянс. Любой участник может забрать награду на общий склад до начала новой недели.</p>
            {Object.entries(d.goals).map(([id,[goal,reward]])=>{
              const value=id==="variety"?d.weekly.materials.length:d.weekly[id];
              const done=d.weekly.claimed.includes(id);
              return <article key={id}>
                <strong>{labels[id]}</strong>
                <p>{{supplies:"Внести ресурсы",variety:"Внести разные виды ресурсов",research:"Завершить исследование"}[id]} · {Math.min(value,goal)} / {goal}</p>
                <progress aria-label={labels[id]} value={Math.min(value,goal)} max={goal}/>
                <button className="primary45" data-week={id} disabled={busy||done||value<goal} onClick={()=>sync({op:"claim_week",key:id,start:d.weekly.start})}>{done?"На складе":"Забрать"} · {list(reward)}</button>
              </article>
            })}
          </section>}
          {d.poll && <section className="poll48">
            <small>СОВЕТ АЛЬЯНСА · {d.poll.total} / {d.members}</small>
            <h2>Что построим дальше?</h2>
            <p>Выбери один модуль. Голос можно изменить или снять. Капитан решает, на что потратить ресурсы. После постройки голосование начнётся заново.</p>
            {Object.values(d.levels).every(n=>n===3)&&<strong>Все модули достигли высшего уровня.</strong>}
            {Object.entries(d.costs).filter(([k])=>d.levels[k]<3).map(([k,cost])=>{
              const mine=d.poll.mine===k;
              const missing=Object.entries(cost).filter(([id,n])=>d.stock[id]<n);
              return <article key={k}>
                <strong>{labels[k]} · Ур. {d.levels[k]+1}</strong>
                <progress aria-label={labels[k]} max={d.members} value={d.poll.counts[k]}/>
                <small>{d.poll.counts[k]} из {d.members} · {missing.length?"Не хватает "+missing.map(([id,n])=>goods[id]+" × "+(n-d.stock[id])).join(", "):"Ресурсы собраны"}</small>
                <button disabled={busy} data-vote={k} aria-pressed={mine} onClick={()=>sync({op:mine?"withdraw":"vote",key:k})}>{mine?"Снять голос":"Голосовать"}</button>
              </article>
            })}
          </section>}
          <h2>Строительство и исследования</h2>
          <div className="modules47">
            {Object.entries(d.missions).map(([id, [k, cost, reward, sec]]) => {
              const level = d.levels[k];
              return (
                <section key={id}>
                  <small>МОДУЛЬ · {level} / 3</small>
                  <h3>{labels[k]}</h3>
                  {level < 3 && (
                    <>
                      <p>{list(d.costs[k])}</p>
                      {d.owner && (
                        <button
                          disabled={busy || !enough(d.stock, d.costs[k])}
                          data-build={k}
                          onClick={() => sync({ op: "build", key: k })}
                        >
                          {level ? "Улучшить" : "Построить"}
                        </button>
                      )}
                    </>
                  )}
                  <article>
                    <small>
                      {sec} с · Завершено {d.discoveries[id] || 0}
                    </small>
                    <h3>{labels[id]}</h3>
                    <p>Затраты · {list(cost)}</p>
                    <p>На склад · {list(reward, level || 1)}</p>
                    {d.owner && (
                      <button
                        disabled={
                          busy || !!a || !level || !enough(d.stock, cost)
                        }
                        data-start={id}
                        onClick={() => sync({ op: "start", key: id })}
                      >
                        Запустить
                      </button>
                    )}
                  </article>
                </section>
              );
            })}
          </div>
          <section>
            <h2>Журнал базы</h2>
            {!d.log.length && <p>Здесь появятся первые вклады команды.</p>}
            {d.log.map((row, i) => (
              <article key={d.revision - i}>
                <small>
                  {new Date(row.at * 1000).toLocaleString("ru")} · {row.name}
                </small>
                {actions[row.op]} · {labels[row.key]}{" "}
                {row.op === "deposit" && "× " + row.qty}
              </article>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
export default function Alliance() {
  const { user, loading } = useAuth();
  if (loading) return null;
  return user ? (
    <Base key={user.username} />
  ) : (
    <Navigate to="/login" replace state={{ next: "/alliance" }} />
  );
}
