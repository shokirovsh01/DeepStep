// Recovered from the stage 45 Pilot bundle.
import * as m from "react";
import * as h from "react/jsx-runtime";
import { Hull as u } from "./Hull";
import { getAccessToken as i, websocketUrl as o } from "../api/client";
import "./FlightRoom.css";
const g = [`#63f8f1`, `#ffb563`, `#f69cff`],
  _ = [
    [`Стрела`, `Капсула`, `Клин`],
    [`Дельта`, `Дуга`, `Перья`],
    [`Ион`, `Плазма`, `Импульс`],
  ];
function v({ kit: e, craft: t }) {
  if (!e) return (0, h.jsx)(u, { model: t });
  let [n, r, i] = e;
  return (0, h.jsxs)(`g`, {
    style: { "--paint": g[i] },
    children: [
      (0, h.jsx)(u, { model: [`scout`, `eclipse`, `falcon`][r] }),
      (0, h.jsx)(`path`, {
        fill: g[i],
        stroke: `#fff`,
        d: [
          `M25 20L79 30 25 40Z`,
          `M19 30Q42 4 78 30Q42 56 19 30`,
          `M14 16L78 30 14 44 30 30Z`,
        ][n],
      }),
      (0, h.jsx)(`ellipse`, {
        cx: `48`,
        cy: `30`,
        rx: `10`,
        ry: `5`,
        fill: `#162248`,
        stroke: `white`,
      }),
      Array.from({ length: i + 1 }, (e, t) =>
        (0, h.jsx)(
          `path`,
          {
            transform: `translate(0 ` + (t - i / 2) * 11 + `)`,
            d: `M22 26L1 30 22 34Z`,
            fill: g[i],
          },
          t,
        ),
      ),
    ],
  });
}
function y({ kit: e, save: t }) {
  let n = e || [0, 0, 0];
  return (0, h.jsxs)(`div`, {
    className: `kit17`,
    children: [
      (0, h.jsx)(`h3`, { children: `Сборка корабля` }),
      (0, h.jsx)(`svg`, {
        viewBox: `0 0 80 60`,
        children: (0, h.jsx)(v, { kit: n }),
      }),
      _.map((r, i) =>
        (0, h.jsxs)(
          `div`,
          {
            children: [
              (0, h.jsx)(`small`, {
                children: [`Корпус`, `Крылья`, `Двигатель`][i],
              }),
              r.map((r, a) =>
                (0, h.jsx)(
                  `button`,
                  {
                    "aria-pressed": !!e && n[i] === a,
                    onClick: () =>
                      t({ kit: n.map((e, t) => (t === i ? a : e)) }),
                    children: r,
                  },
                  r,
                ),
              ),
            ],
          },
          i,
        ),
      ),
      (0, h.jsx)(`button`, {
        onClick: () => t({ kit: null }),
        children: `Вернуть корабль из ангара`,
      }),
    ],
  });
}
function b({ viewer: e, room: t, leave: n }) {
  var r, a;
  let [s, c] = (0, m.useState)(null),
    [l, u] = (0, m.useState)(`Соединение…`),
    [d, f] = (0, m.useState)(!1),
    p = (0, m.useRef)(null),
    g = (0, m.useRef)(0),
    [_] = (0, m.useState)(() => {
      try {
        var t;
        return (
          ((t = JSON.parse(
            localStorage.getItem(`deepstep.flight.v2.` + JSON.stringify(e)),
          )) == null
            ? void 0
            : t.kit) || [0, 0, 0]
        );
      } catch {
        return [0, 0, 0];
      }
    });
  function y(e) {
    var t;
    ((t = p.current) == null ? void 0 : t.readyState) === 1 &&
      p.current.send(JSON.stringify(e));
  }
  (0, m.useEffect)(() => {
    let e = new WebSocket(o(`/ws/chess/flight/` + t + `/`));
    ((p.current = e),
      (e.onopen = () => e.send(JSON.stringify({ token: i(), kit: _ }))),
      (e.onmessage = (e) => {
        (c(JSON.parse(e.data)), u(``));
      }),
      (e.onclose = (e) => {
        (c(null),
          u(
            e.code === 4409
              ? `Комната занята или ты уже в ней.`
              : e.code === 4401
                ? `Войди в аккаунт заново.`
                : `Связь потеряна. Открой комнату снова.`,
          ));
      }));
    let n = () => e.close();
    return (
      window.addEventListener(`pagehide`, n),
      () => {
        (window.removeEventListener(`pagehide`, n),
          (e.onclose = null),
          e.close());
      }
    );
  }, [t, _]);
  let b = s == null ? void 0 : s.players.find((t) => t.name === e);
  function x(e) {
    let t = e.currentTarget.getBoundingClientRect();
    y({
      target: [
        ((e.clientX - t.left) / t.width) * 100,
        ((e.clientY - t.top) / t.height) * 100,
      ].map((e) => Math.min(96, Math.max(4, e))),
    });
  }
  let S = location.origin + `/flight?fleet=` + t;
  return (0, h.jsxs)(`main`, {
    className: `fleet17`,
    children: [
      (0, h.jsxs)(`nav`, {
        children: [
          (0, h.jsx)(`button`, { onClick: n, children: `← К карте` }),
          (0, h.jsx)(`button`, {
            onClick: async () => {
              try {
                (await navigator.clipboard.writeText(S), f(!0));
              } catch {
                window.prompt(`Ссылка для друга`, S);
              }
            },
            children: d ? `Скопировано ✓` : `Ссылка для друга`,
          }),
        ],
      }),
      (0, h.jsxs)(`div`, {
        className: `arena17`,
        onPointerDown: (e) => {
          (e.currentTarget.setPointerCapture(e.pointerId), x(e));
        },
        onPointerMove: (e) => {
          e.currentTarget.hasPointerCapture(e.pointerId) &&
            performance.now() - g.current > 55 &&
            ((g.current = performance.now()), x(e));
        },
        children: [
          (s == null ? void 0 : s.racing) &&
            s.gates.map(([e, t], n) =>
              (0, h.jsx)(
                `button`,
                {
                  className: `gate17`,
                  "aria-current": (b == null ? void 0 : b.gate) === n,
                  style: { left: e + `%`, top: t + `%` },
                  onPointerDown: (e) => e.stopPropagation(),
                  onClick: () => y({ target: [e, t] }),
                  children: n + 1,
                },
                n,
              ),
            ),
          (s == null || (r = s.event) == null ? void 0 : r.kind) === `comet` &&
            (0, h.jsx)(`span`, {
              className: `comet17`,
              style: { left: s.event.x + `%`, top: s.event.y + `%` },
              children: `☄`,
            }),
          s == null
            ? void 0
            : s.players.map((e, t) =>
                (0, h.jsxs)(
                  `div`,
                  {
                    className: `pilot17`,
                    style: {
                      left: e.x + `%`,
                      top: e.y + `%`,
                      color: t ? `#ffc782` : `#7bfafa`,
                    },
                    children: [
                      (0, h.jsx)(`svg`, {
                        viewBox: `0 0 80 60`,
                        style: {
                          transform: `rotate(` + e.angle + `rad)`,
                          filter:
                            `drop-shadow(0 0 ` +
                            (e.boost > s.now ? 14 : 4) +
                            `px currentColor)`,
                        },
                        children: (0, h.jsx)(v, { kit: e.kit }),
                      }),
                      (0, h.jsx)(`small`, { children: e.name }),
                    ],
                  },
                  e.id,
                ),
              ),
          (0, h.jsx)(`strong`, {
            children:
              l ||
              (s == null ? void 0 : s.count) ||
              (s != null && s.winner
                ? `Финиш · ` + s.winner
                : s != null && s.racing
                  ? `Ворота ` + ((b == null ? void 0 : b.gate) + 1) + ` / 5`
                  : `Свободный полёт`),
          }),
        ],
      }),
      (0, h.jsxs)(`footer`, {
        children: [
          (0, h.jsx)(`div`, {
            children:
              s == null
                ? void 0
                : s.players.map((e) =>
                    (0, h.jsxs)(
                      `b`,
                      {
                        children: [
                          e.name,
                          ` `,
                          e.ready ? `✓` : e.gate + `/5`,
                          ` `,
                        ],
                      },
                      e.id,
                    ),
                  ),
          }),
          (0, h.jsx)(`small`, {
            children:
              (s == null || (a = s.event) == null ? void 0 : a.kind) === `comet`
                ? `Поймай комету для ускорения на 3 с`
                : s != null && s.event
                  ? `Солнечная вспышка ускоряет оба корабля`
                  : s != null && s.racing
                    ? `Проходи ворота по порядку`
                    : (s == null ? void 0 : s.players.length) === 1
                      ? `Пригласи второго пилота по ссылке`
                      : `Коснись карты, чтобы лететь`,
          }),
          b &&
            !s.racing &&
            (0, h.jsx)(`button`, {
              disabled: b.ready,
              onClick: () => y({ ready: !0 }),
              children: b.ready
                ? `Ждём друга…`
                : s.winner
                  ? `Реванш`
                  : `Готов к гонке`,
            }),
        ],
      }),
    ],
  });
}
export { v as Vessel, y as Workshop, b as Fleet };
