import { useEffect, useRef, useState } from 'react';
import { advanceReveal, initialReveal } from '../lib/smooth-replies';

const frameInterval = 45;

function reducedMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function usePacedText(text: string, streaming: boolean) {
  const paced = useRef(streaming && !reducedMotion());
  if (streaming && !paced.current && !reducedMotion()) paced.current = true;
  const [revealed, setRevealed] = useState(() =>
    paced.current ? initialReveal(text) : text.length,
  );
  const latest = useRef({ text, streaming });
  latest.current = { text, streaming };
  const done = !paced.current || revealed >= text.length;
  useEffect(() => {
    if (done) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (now - last < frameInterval) return;
      const elapsed = now - last;
      last = now;
      const { text: current, streaming: live } = latest.current;
      setRevealed((position) => advanceReveal(current, position, elapsed, !live));
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [done]);
  return done ? text : text.slice(0, Math.min(revealed, text.length));
}
