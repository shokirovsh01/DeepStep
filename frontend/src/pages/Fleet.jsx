import { useState, useEffect } from "react";
import { Hull } from "./Hull";
import "./fleet.css";

const names = { scout: "Искра", atlas: "Атлас", comet: "Комета" };
export default function Fleet({ data, goods, load, busy }) {
  const [now, setNow] = useState(data.fleet.now);
  const [routes, choose] = useState({});
  const [loads, change] = useState({});
  useEffect(() => {
    const start = Date.now();
    setNow(data.fleet.now);
    const timer = setInterval(
      () => setNow(data.fleet.now + Math.floor((Date.now() - start) / 1000)),
      1000,
    );
    return () => clearInterval(timer);
  }, [data.fleet.now]);
  const { ships, hulls, known, chart, log } = data.fleet;
  return (
    <section id="fleet" className="fleet46">
      <small>
        ОТКРЫТО СИСТЕМ · {known.length} / {chart.length}
      </small>
      <h2>Космическая флотилия</h2>
      <p>
        Собери сырьё и изготовь на заводе сплав и топливо. Исследуй сектор,
        затем доставляй грузы на его станцию. Каждый рейс стоит одну единицу
        топлива. По прибытии прими корабль, чтобы разгрузить его.
      </p>
      <div className="chart46">
        {chart.map((c, i) => (
          <div key={i} data-known={c.known}>
            <b>
              {c.known ? "✦" : "◇"} {c.name}
            </b>
            <small>
              {c.known
                ? goods[c.goods] + " → " + goods[c.reward]
                : "Двигатель " + c.level + "+"}
            </small>
          </div>
        ))}
      </div>
      <div className="ships46">
        {Object.entries(hulls).map(([model, h]) => {
          const ship = ships[model],
            t = ship?.trip,
            level = ship?.engine || 1;
          const sector = routes[model] ?? 0,
            c = chart[sector];
          const cargo = c.known ? (loads[model] ?? 1) : 0;
          const left = t ? Math.max(0, t.end - now) : 0;
          const act = (op, extra = {}) => load({ op, model, ...extra });
          const blocked =
            level < c.level
              ? "Нужен двигатель уровня " + c.level
              : !c.known &&
                  Object.values(ships).some((s) => s.trip?.sector === sector)
                ? "Разведка уже идёт"
                : !data.free.fuel
                  ? "Нужно топливо"
                  : cargo > data.free[c.goods]
                    ? "Не хватает груза"
                    : "";
          return (
            <article key={model} data-model={model}>
              <div className="sky46">
                <svg viewBox="0 0 80 60" aria-hidden="true">
                  <Hull model={model} />
                </svg>
              </div>
              <h3>{names[model]}</h3>
              <small>
                Трюм · {h.capacity}　 Скорость ×{h.speed * level}
              </small>
              {!ship ? (
                <>
                  <p>
                    {Object.entries(h.cost)
                      .map(([k, v]) => goods[k] + " × " + v)
                      .join(" + ")}
                  </p>
                  <button
                    data-op="build"
                    className="primary45"
                    disabled={
                      busy ||
                      Object.entries(h.cost).some(([k, v]) => data.free[k] < v)
                    }
                    onClick={() => act("build")}
                  >
                    Построить
                  </button>
                </>
              ) : t ? (
                <>
                  <p>
                    {t.cargo
                      ? "Доставка · " +
                        goods[chart[t.sector].goods] +
                        " × " +
                        t.cargo
                      : "Разведка"}{" "}
                    → {chart[t.sector].name}
                  </p>
                  <progress
                    aria-label="Полёт"
                    value={Math.max(0, t.end - t.start - left)}
                    max={t.end - t.start}
                  />
                  <p>
                    {goods[t.reward]} × {t.amount}
                  </p>
                  <button
                    data-op="dock"
                    className="primary45"
                    disabled={busy || left > 0}
                    onClick={() => act("dock")}
                  >
                    {left ? "В пути · " + left + " с" : "Принять корабль"}
                  </button>
                </>
              ) : (
                <>
                  <p>Двигатель · {level} / 4</p>
                  {level < 4 && (
                    <button
                      data-op="engine"
                      disabled={busy || data.free.core < level}
                      onClick={() => act("engine")}
                    >
                      Улучшить · Ядро × {level}
                    </button>
                  )}
                  <label>
                    Направление
                    <select
                      value={sector}
                      onChange={(e) =>
                        choose({ ...routes, [model]: +e.target.value })
                      }
                    >
                      {chart.map((s, i) => (
                        <option key={i} value={i}>
                          {s.name} · ур. {s.level}
                        </option>
                      ))}
                    </select>
                  </label>
                  {c.known ? (
                    <label>
                      Груз · {goods[c.goods]}
                      <select
                        value={cargo}
                        onChange={(e) =>
                          change({ ...loads, [model]: +e.target.value })
                        }
                      >
                        {Array.from({ length: h.capacity }, (_, i) => (
                          <option key={i}>{i + 1}</option>
                        ))}
                      </select>
                    </label>
                  ) : null}
                  <p>
                    {blocked ||
                      "В пути " +
                        Math.max(5, Math.floor(c.seconds / (level * h.speed))) +
                        " с · " +
                        (c.known
                          ? goods[c.reward] + " × " + cargo
                          : "Кристалл × " + (2 + level))}
                  </p>
                  <button
                    className="primary45"
                    data-op="launch"
                    disabled={busy || !!blocked}
                    onClick={() => act("launch", { sector, cargo })}
                  >
                    {c.known ? "Отправить груз" : "Исследовать"}
                  </button>
                </>
              )}
            </article>
          );
        })}
      </div>
      {!!log.length && (
        <details>
          <summary>Бортовой журнал · {log.length}</summary>
          {log.map((t) => (
            <p key={t.model + t.end}>
              {new Date(t.end * 1000).toLocaleString("ru")} · {names[t.model]} ·{" "}
              {chart[t.sector].name} · {t.cargo ? "Доставка" : "Открытие"} · +
              {t.amount} {goods[t.reward]}
            </p>
          ))}
        </details>
      )}
    </section>
  );
}
