import { useEffect } from "react";
import { useLocation } from "react-router-dom";

export function useResultAnchor(ready) {
  const { hash } = useLocation();
  const target = /^#[1-9]\d*$/.test(hash) ? hash.slice(1) : "";
  useEffect(() => {
    if (!ready || !target) return;
    const item = document.getElementById(target);
    if (!item) return;
    item.scrollIntoView({ block: "center" });
    item.focus({ preventScroll: true });
  }, [ready, target]);
  return target;
}
