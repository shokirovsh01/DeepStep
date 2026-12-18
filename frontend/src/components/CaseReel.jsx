import {reducedMotionQuery} from "../motion";
import { useEffect, useMemo, useRef } from "react";
import { TitleBadge } from "./MemberBadge";
import { useI18n } from "../context/useI18n";

const tileWidth = 132;
const lapDuration = 1750;

export function CaseReel({ available, roll, onReveal }) {
  const strip = useRef(null);
  const winner = useRef(null);
  const pool = roll?.pool;
  const prize = roll?.prize;
  const items = useMemo(() => {
    if (!pool?.length) return [];
    const repeats = Math.ceil(8 / pool.length);
    return Array.from({ length: repeats }, () => pool).flat();
  }, [pool]);

  useEffect(() => { winner.current = prize; }, [prize]);

  useEffect(() => {
    const track = strip.current;
    if (!track || !items.length) return;
    const width = items.length * tileWidth;
    const speed = width / lapDuration;
    const reducedMotion = reducedMotionQuery().matches;
    let frame;
    let started;
    let previous;
    let position = 0;
    let braking = null;

    function draw(offset) {
      const loop = offset % width;
      // Three identical passes cover the viewport on both sides of the pointer.
      track.style.transform = "translate3d(" + (-width - tileWidth / 2 - loop) + "px, 0, 0)";
    }

    function tick(now) {
      started ??= now;
      const delta = now - (previous ?? now);
      previous = now;
      const prizeIndex = items.findIndex((title) => title.code === winner.current?.code);
      const target = prizeIndex * tileWidth;
      if (reducedMotion && prizeIndex >= 0) {
        draw(target);
        onReveal();
        return;
      }

      if (braking) {
        const time = Math.min(1, (now - braking.start) / braking.duration);
        draw(braking.from + braking.distance * (1 - (1 - time) ** 2));
        if (time === 1) {
          draw(target);
          onReveal();
          return;
        }
      } else if (!reducedMotion) {
        position = (position + Math.min(delta, 56) * speed) % width;
        draw(position);
        const distance = (target - position + width) % width;
        if (prizeIndex >= 0 && now - started >= 520 && distance >= speed * 295 && distance <= speed * 420) {
          braking = { start: now, from: position, distance, duration: 2 * distance / speed };
        }
      }
      frame = requestAnimationFrame(tick);
    }

    draw(0);
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [items, onReveal]);

  return (
    <div className="case-window" aria-hidden="true">
      {items.length ? (
        <div ref={strip} className="case-strip" style={{ "--case-card-width": tileWidth + "px", "--case-start": -(items.length + 0.5) * tileWidth + "px" }}>
          {[...items, ...items, ...items].map((title, index) => (
            <span key={index} className="case-tile" data-title={title.code}><TitleBadge title={title} /></span>
          ))}
        </div>
      ) : (
        <div className="case-idle">
          {available.slice(0, 5).map((title) => <TitleBadge key={title.code} title={title} />)}
        </div>
      )}
    </div>
  );
}

export function CaseReveal({ title }) {
  const { t } = useI18n();
  const rays = title.tier === "legendary" ? 18 : title.tier === "rare" ? 12 : 0;
  return (
    <div role="status" className={"case-reveal case-reveal-" + title.tier}>
      {rays > 0 && (
        <div className="case-burst" aria-hidden="true">
          <span className="case-burst-ring" />
          {Array.from({ length: rays }, (_, index) => (
            <i key={index} style={{ "--ray-angle": index * 360 / rays + "deg", "--ray-delay": index % 3 * 30 + "ms" }} />
          ))}
        </div>
      )}
      <div className="case-reveal-content">
        <p className="text-xs font-semibold">{t("cases.tier." + title.tier)}</p>
        <p className="text-base font-bold">{t("cases.won")}</p>
        <TitleBadge title={title} />
      </div>
    </div>
  );
}
