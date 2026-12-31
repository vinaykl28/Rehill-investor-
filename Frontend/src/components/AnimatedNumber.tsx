import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';

interface AnimatedNumberProps {
  value: number;
  formatter: (n: number) => string;
  durationMs?: number;
}

export default function AnimatedNumber({ value, formatter, durationMs = 550 }: AnimatedNumberProps) {
  const reduceMotion = useReducedMotion();
  const [display, setDisplay] = useState<number>(reduceMotion ? value : 0);
  const hasAnimatedRef = useRef(false);

  useEffect(() => {
    if (reduceMotion || value === 0 || hasAnimatedRef.current) {
      setDisplay(value);
      return;
    }

    hasAnimatedRef.current = true;
    let rafId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(value * eased);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplay(value);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, durationMs, reduceMotion]);

  return <>{formatter(display)}</>;
}
