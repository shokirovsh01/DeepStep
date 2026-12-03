import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";

export const nativeApp = Boolean(window.deepStepAndroid);
const standalone = window.matchMedia("(display-mode: standalone)");
const phone = window.matchMedia("(max-width: 39.99rem)");

export function useMobileLayout() {
  const { pathname } = useLocation();
  const [compact, setCompact] = useState(() => phone.matches || standalone.matches);
  useEffect(() => {
    const update = () => setCompact(phone.matches || standalone.matches);
    phone.addEventListener("change", update);
    standalone.addEventListener("change", update);
    return () => {
      phone.removeEventListener("change", update);
      standalone.removeEventListener("change", update);
    };
  }, []);
  return nativeApp || compact || pathname === "/mobile" || pathname === "/mobile/menu";
}
