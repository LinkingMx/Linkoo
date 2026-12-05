import { useEffect, useState } from 'react';
import { useAvatarState, type AvatarInput, type AvatarMood } from '../lib/avatar-state';

const FRAME_NAMES = ['neutral', 'happy', 'thinking', 'surprised', 'sleepy', 'love'] as const;
type Frame = (typeof FRAME_NAMES)[number];

const MOOD_FRAMES: Record<AvatarMood, Frame> = {
  idle: 'neutral',
  thinking: 'thinking',
  working: 'surprised',
  typing: 'neutral',
  waiting: 'surprised',
  done: 'happy',
  error: 'neutral',
  offline: 'sleepy',
};

const MOOD_LABELS: Partial<Record<AvatarMood, string>> = {
  thinking: 'Thinking',
  typing: 'Typing',
  waiting: 'Waiting for you',
  error: 'Something failed',
  offline: 'Offline',
};

const frameSrc = (frame: Frame, scale: 1 | 2) => `/mascot/${frame}@${scale}x.webp`;

let preloaded = false;
function preloadFrames() {
  if (preloaded || typeof Image === 'undefined') return;
  preloaded = true;
  for (const frame of FRAME_NAMES) {
    for (const scale of [1, 2] as const) new Image().src = frameSrc(frame, scale);
  }
}

function motionAllowed() {
  return window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches ?? false;
}

function useBlink(active: boolean) {
  const [blinking, setBlinking] = useState(false);
  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(
        () => {
          if (document.visibilityState === 'visible' && motionAllowed()) {
            setBlinking(true);
            timer = setTimeout(() => {
              setBlinking(false);
              schedule();
            }, 120);
          } else schedule();
        },
        4000 + Math.random() * 2000,
      );
    };
    schedule();
    return () => {
      clearTimeout(timer);
      setBlinking(false);
    };
  }, [active]);
  return blinking;
}

export function MascotHeader({ input, className }: { input: AvatarInput; className?: string }) {
  const { mood, status } = useAvatarState(input);
  const blinking = useBlink(mood === 'idle');
  useEffect(preloadFrames, []);
  const frame: Frame = mood === 'idle' && blinking ? 'sleepy' : MOOD_FRAMES[mood];
  const pill =
    mood === 'working'
      ? status
      : mood === 'waiting'
        ? (status ?? MOOD_LABELS.waiting)
        : MOOD_LABELS[mood];
  return (
    <div className={`mascot-header${className ? ` ${className}` : ''}`} data-mood={mood}>
      <div className="mascot-frame">
        <img
          className="mascot-img"
          src={frameSrc(frame, 1)}
          srcSet={`${frameSrc(frame, 1)} 1x, ${frameSrc(frame, 2)} 2x`}
          alt=""
          width={56}
          height={56}
          draggable={false}
        />
      </div>
      <p className="mascot-name">
        <span aria-hidden="true">┤ </span>Linkoo<span aria-hidden="true"> ├</span>
      </p>
      <div className="mascot-status" aria-live="polite" data-empty={pill ? undefined : ''}>
        {pill ? (
          <span className="mascot-pill">
            {pill}
            {mood === 'typing' && (
              <span className="mascot-dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            )}
          </span>
        ) : null}
      </div>
    </div>
  );
}
