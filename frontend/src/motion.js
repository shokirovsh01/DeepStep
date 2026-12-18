export function reducedMotionQuery(){
  return window.matchMedia(document.documentElement.hasAttribute("data-force-motion")
    ? "not all" : "(prefers-reduced-motion: reduce)");
}
