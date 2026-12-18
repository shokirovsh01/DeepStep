import { useEffect, useRef } from "react";

export const flightDuration = 6200;

const stars = Array.from({ length: 146 }, (_, index) => ({
  angle: index * 2.399963,
  depth: ((index * 67) % 149) / 149,
  radius: .11 + ((index * 83) % 113) / 135,
  shine: .28 + ((index * 7) % 19) / 27,
  warm: index % 7 === 0,
}));

export default function GalaxyFlight() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas.getContext("2d");
    if (!context) return;
    let width;
    let height;
    let frame;
    const start = performance.now();

    function resize() {
      const bounds = canvas.getBoundingClientRect();
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
      width = bounds.width;
      height = bounds.height;
      canvas.width = Math.ceil(width * pixelRatio);
      canvas.height = Math.ceil(height * pixelRatio);
      context.scale(pixelRatio, pixelRatio);
    }

    function paint(now) {
      const progress = Math.min((now - start) / flightDuration, 1);
      const speed = Math.sin(Math.PI * progress) ** 3;
      const fade = Math.min(progress * 8 + .24, (1 - progress) * 7, 1);
      const centerX = width * (.5 + .11 * progress);
      const centerY = height * (.51 - .08 * progress);
      const scale = Math.max(width, height);
      context.clearRect(0, 0, width, height);
      for (const star of stars) {
        const depth = 1 - ((star.depth + progress ** 1.4 * 2.1) % 1);
        const x = Math.cos(star.angle);
        const y = Math.sin(star.angle);
        const distance = depth ** 2 * star.radius * scale;
        context.globalAlpha = fade * star.shine * (.3 + depth * .7);
        context.strokeStyle = star.warm ? "#ffd2a0" : "#c9dcff";
        context.lineWidth = .65 + depth * 1.8;
        context.beginPath();
        context.moveTo(centerX + x * distance, centerY + y * distance);
        const tail = Math.max(0, distance - 1.4 - speed * distance * .26);
        context.lineTo(centerX + x * tail, centerY + y * tail);
        context.stroke();
      }
      if (progress < 1) frame = requestAnimationFrame(paint);
    }

    const observer = new ResizeObserver(resize);
    resize();
    observer.observe(canvas);
    frame = requestAnimationFrame(paint);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  return <canvas className="galaxy-flight-stars" ref={canvasRef} aria-hidden="true" />;
}
