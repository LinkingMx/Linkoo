import { useEffect, useRef, type RefObject } from 'react';
// Linkoo: Linking's 16x16 pixel robot replaces Nod's mark. Frame follows currentColor; screen uses --brand-screen (dark in both themes); rays and eyes use the rose tokens.
// Place inside any SVG with a transform.
export function RobotPixels() {
  return (
    <>
      <g className="bot-rays" fill="var(--brand-ray)">
        <rect x="7" y="0" width="2" height="1" />
        <rect x="3" y="0" width="1" height="1" />
        <rect x="4" y="1" width="1" height="1" />
        <rect x="12" y="0" width="1" height="1" />
        <rect x="11" y="1" width="1" height="1" />
      </g>
      <g fill="currentColor">
        <rect x="7" y="2" width="2" height="2" />
        <rect x="3" y="4" width="10" height="1" />
        <rect x="3" y="13" width="10" height="1" />
        <rect x="2" y="5" width="1" height="8" />
        <rect x="13" y="5" width="1" height="8" />
        <rect x="1" y="7" width="1" height="4" />
        <rect x="14" y="7" width="1" height="4" />
      </g>
      <rect x="4" y="6" width="8" height="6" fill="var(--brand-screen, currentColor)" />
      <g className="bot-eyes">
        <rect className="bot-eye" x="5" y="8" width="2" height="2" fill="var(--brand-eye)" />
        <rect className="bot-eye" x="9" y="8" width="2" height="2" fill="var(--brand-eye)" />
      </g>
    </>
  );
}

// Linkoo: one shared pointermove listener moves every registered robot's eyes by whole cells (max 1 per axis).
// Off for reduced motion and coarse pointers. Reads rects in rAF, then writes; no per-instance listeners.
const eyeTargets = new Set<Element>();
let eyeFrame = 0;
let eyePointer = { x: 0, y: 0 };
function updateEyes() {
  eyeFrame = 0;
  const reads = [...eyeTargets].map((el) => {
    const r = el.getBoundingClientRect();
    return [
      el,
      eyePointer.x - (r.left + r.width / 2),
      eyePointer.y - (r.top + r.height / 2),
      r.width / 2,
    ] as const;
  });
  for (const [el, dx, dy, half] of reads) {
    const dead = Math.max(half, 8);
    const x = Math.abs(dx) < dead ? 0 : Math.sign(dx);
    const y = Math.abs(dy) < dead ? 0 : Math.sign(dy);
    const eyes = el.querySelector<SVGGElement>('.bot-eyes');
    if (eyes) eyes.style.transform = `translate(${x}px, ${y}px)`;
  }
}
let reducedMotion: MediaQueryList | undefined;
function onEyePointer(event: PointerEvent) {
  reducedMotion ??= window.matchMedia('(prefers-reduced-motion: reduce)');
  if (reducedMotion.matches) return;
  eyePointer = { x: event.clientX, y: event.clientY };
  if (!eyeFrame) eyeFrame = requestAnimationFrame(updateEyes);
}
export function useRobotEyes(ref: RefObject<Element | null>, enabled = true) {
  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el || typeof window === 'undefined' || !window.matchMedia) return;
    if (
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      !window.matchMedia('(pointer: fine)').matches
    )
      return;
    if (!eyeTargets.size) window.addEventListener('pointermove', onEyePointer, { passive: true });
    eyeTargets.add(el);
    return () => {
      eyeTargets.delete(el);
      if (eyeTargets.size) return;
      window.removeEventListener('pointermove', onEyePointer);
      cancelAnimationFrame(eyeFrame);
      eyeFrame = 0;
    };
  }, [ref, enabled]);
}

export function BrandMark({ small = false }: { small?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  useRobotEyes(ref, !small);
  return (
    <span
      ref={ref}
      className={`brand-glyph ${small ? 'brand-glyph-small' : ''}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 16 16" shapeRendering="crispEdges">
        <RobotPixels />
      </svg>
    </span>
  );
}

// Wordmark plus credit to the Nod project by n8n that Linkoo is built on.
export function BrandName() {
  return (
    <span className="brand-name">
      <span className="brand-word">Linkoo</span>
      <span className="brand-credit">by Nod</span>
    </span>
  );
}
