import { useEffect, useRef, useState } from 'react';
import {
  ERROR_TEXT,
  clampPillLabel,
  useAvatarState,
  type AvatarInput,
  type AvatarMood,
  type AvatarState,
} from '../lib/avatar-state';
import { useActivityLog } from '../lib/activity-log';
import { useMascotAnimated } from '../lib/mascot-motion';
import { t } from '../../shared/i18n';

const FRAME_NAMES = [
  'neutral',
  'happy',
  'thinking',
  'surprised',
  'sleepy',
  'love',
  'error',
  'working',
  'listening',
] as const;
type Frame = (typeof FRAME_NAMES)[number];

const MOOD_FRAMES: Record<AvatarMood, Frame> = {
  idle: 'neutral',
  thinking: 'thinking',
  working: 'working',
  typing: 'neutral',
  waiting: 'listening',
  done: 'happy',
  error: 'error',
  offline: 'sleepy',
};

const STILL_FRAMES: Record<AvatarMood, Frame> = {
  idle: 'neutral',
  thinking: 'neutral',
  working: 'neutral',
  typing: 'neutral',
  waiting: 'listening',
  done: 'neutral',
  error: 'error',
  offline: 'sleepy',
};

function moodLabels(): Partial<Record<AvatarMood, string>> {
  return {
    idle: t('Ready when you are'),
    done: t('Done'),
    thinking: t('Thinking'),
    working: t('Working'),
    typing: t('Typing'),
    waiting: t('Waiting for you'),
    error: t('Something went wrong'),
    offline: t('Offline'),
  };
}

const MOOD_ANIM: Record<AvatarMood, string | null> = {
  idle: 'idle',
  thinking: 'thinking',
  working: 'working',
  typing: 'typing',
  waiting: 'waiting',
  done: 'done',
  error: 'error',
  offline: 'offline',
};

// Animations likely to be needed right after the current mood
const NEXT_MOODS: Partial<Record<AvatarMood, AvatarMood[]>> = {
  idle: ['thinking'],
  thinking: ['working', 'typing'],
  working: ['done'],
};

const MOOD_PREFIX: Partial<Record<AvatarMood, string>> = { waiting: '▸ ', error: '! ' };
const ANNOUNCE_MOODS: readonly AvatarMood[] = ['waiting', 'error', 'offline', 'working'];
const CHANGE_BLINK_MS = 80;
const IDLE_BLINK_MS = 120;
const ANNOUNCE_GAP_MS = 3000;

const frameSrc = (frame: Frame, scale: 1 | 2) => `/mascot/${frame}@${scale}x.webp`;

let preloaded = false;
function preloadFrames() {
  if (preloaded || typeof Image === 'undefined') return;
  preloaded = true;
  for (const frame of FRAME_NAMES) {
    for (const scale of [1, 2] as const) new Image().src = frameSrc(frame, scale);
  }
}

const animSrc = (name: string, scale: 1 | 2) => `/mascot/anim/${name}@${scale}x.webp`;

const animLoads = new Map<string, Promise<boolean>>();
const animLoaded = new Set<string>();
function loadAnim(name: string): Promise<boolean> {
  let load = animLoads.get(name);
  if (!load) {
    load = new Promise<boolean>((resolve) => {
      if (typeof Image === 'undefined') return resolve(false);
      const img = new Image();
      img.onload = () => {
        animLoaded.add(name);
        resolve(true);
      };
      img.onerror = () => resolve(false);
      img.src = animSrc(name, 2);
    });
    animLoads.set(name, load);
  }
  return load;
}

function useAnimReady(name: string | null) {
  const [ready, setReady] = useState(() => (name ? animLoaded.has(name) : false));
  useEffect(() => {
    if (!name) {
      setReady(false);
      return;
    }
    let live = true;
    setReady(animLoaded.has(name));
    void loadAnim(name).then((ok) => {
      if (live) setReady(ok);
    });
    return () => {
      live = false;
    };
  }, [name]);
  return ready;
}

function motionAllowed() {
  return window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches ?? false;
}

function useIdleBlink(active: boolean) {
  const [blinking, setBlinking] = useState(false);
  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(
        () => {
          if (document.visibilityState !== 'visible' || !motionAllowed()) return schedule();
          const double = Math.random() < 0.2;
          setBlinking(true);
          timer = setTimeout(() => {
            setBlinking(false);
            if (!double) return schedule();
            timer = setTimeout(() => {
              setBlinking(true);
              timer = setTimeout(() => {
                setBlinking(false);
                schedule();
              }, IDLE_BLINK_MS);
            }, IDLE_BLINK_MS);
          }, IDLE_BLINK_MS);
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

function useBlinkedFrame(target: Frame, skipBlink: boolean) {
  const [shown, setShown] = useState<Frame>(target);
  const current = useRef<Frame>(target);
  useEffect(() => {
    if (current.current === target) {
      setShown(target);
      return;
    }
    const settle = () => {
      current.current = target;
      setShown(target);
    };
    if (target === 'sleepy' || current.current === 'sleepy' || skipBlink || !motionAllowed()) {
      settle();
      return;
    }
    current.current = target;
    setShown('sleepy');
    const timer = setTimeout(() => setShown(target), CHANGE_BLINK_MS);
    return () => clearTimeout(timer);
  }, [target, skipBlink]);
  return shown;
}

function useAnnouncement(mood: AvatarMood, text: string | undefined) {
  const [spoken, setSpoken] = useState('');
  const last = useRef(0);
  const latest = useRef(text);
  latest.current = text;
  useEffect(() => {
    if (!ANNOUNCE_MOODS.includes(mood)) {
      setSpoken('');
      return;
    }
    const wait = Math.max(0, ANNOUNCE_GAP_MS - (Date.now() - last.current));
    const timer = setTimeout(() => {
      last.current = Date.now();
      setSpoken(latest.current ?? '');
    }, wait);
    return () => clearTimeout(timer);
  }, [mood]);
  return spoken;
}

function MascotTerminal({
  input,
  mood,
  status,
}: {
  input: AvatarInput;
  mood: AvatarMood;
  status?: string;
}) {
  const { lines, clock } = useActivityLog(input, { mood, status });
  return (
    <div className="mascot-terminal" aria-hidden="true">
      <div className="mascot-terminal-head">
        <span>┤ linkoo.log ├</span>
        <span>{clock}</span>
      </div>
      <div className="mascot-terminal-body">
        {lines.map((line) => (
          <div className="mascot-log-line" key={`${line.at}-${line.tag}-${line.text}`}>
            <span className="mascot-log-tag">{line.tag}</span>
            {line.text}
          </div>
        ))}
        <div className="mascot-log-line">
          <span className="mascot-log-tag">›</span>
          <span className="mascot-log-cursor" />
        </div>
      </div>
    </div>
  );
}

export function MascotHeader({
  input,
  className,
  variant = 'plate',
  override,
}: {
  input: AvatarInput;
  override?: AvatarState;
  className?: string;
  variant?: 'plate' | 'bar';
}) {
  const derived = useAvatarState(input);
  const { mood, status } = override ?? derived;
  const motion = useMascotAnimated();
  const animName = motion ? MOOD_ANIM[mood] : null;
  const animated = useAnimReady(animName);
  const blinking = useIdleBlink(motion && mood === 'idle' && !animated);
  const target = useBlinkedFrame((motion ? MOOD_FRAMES : STILL_FRAMES)[mood], !motion || animated);
  useEffect(preloadFrames, []);
  useEffect(() => {
    if (!motion) return;
    for (const next of NEXT_MOODS[mood] ?? []) {
      const name = MOOD_ANIM[next];
      if (name) void loadAnim(name);
    }
  }, [mood, motion]);
  const frame: Frame = blinking ? 'sleepy' : target;
  const labels = moodLabels();
  const shownStatus = status === ERROR_TEXT ? t('Something went wrong') : status;
  const pill =
    mood === 'working' || mood === 'waiting' ? (shownStatus ?? labels[mood]) : labels[mood];
  const spoken = useAnnouncement(mood, pill);
  const plate = variant === 'plate';
  const size = plate ? 96 : 72;
  const pillNode = (
    <div className="mascot-status" aria-hidden="true">
      {pill ? (
        <span className="mascot-pill" key={motion ? pill : undefined}>
          <span className="mascot-pill-text">
            {MOOD_PREFIX[mood]}
            {clampPillLabel(pill)}
          </span>
        </span>
      ) : null}
    </div>
  );
  return (
    <div
      className={`mascot-header ${plate ? 'mascot-plate' : 'mascot-mobile'}${className ? ` ${className}` : ''}`}
      data-mood={mood}
    >
      <div className="mascot-avatar">
        <div className="mascot-signal" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <div className="mascot-frame">
          <picture>
            {animated && animName ? (
              <source
                media="(prefers-reduced-motion: no-preference)"
                srcSet={
                  plate
                    ? `${animSrc(animName, 1)} 1x, ${animSrc(animName, 2)} 2x`
                    : `${animSrc(animName, 2)} 2x`
                }
              />
            ) : null}
            <img
              className="mascot-img"
              src={frameSrc(frame, plate ? 1 : 2)}
              srcSet={
                plate
                  ? `${frameSrc(frame, 1)} 1x, ${frameSrc(frame, 2)} 2x`
                  : `${frameSrc(frame, 2)} 2x`
              }
              alt=""
              width={size}
              height={size}
              draggable={false}
            />
          </picture>
        </div>
      </div>
      {plate ? (
        <>
          <div className="mascot-id">
            <div className="mascot-title">
              <p className="mascot-name">Linkoo</p>
              <p className="mascot-credit">by Nod</p>
            </div>
            {pillNode}
          </div>
          <MascotTerminal input={input} mood={mood} status={status} />
        </>
      ) : (
        <div className="mascot-mobile-label">
          <p className="mascot-name">Linkoo</p>
          {pillNode}
        </div>
      )}
      <p className="sr-only" role="status" aria-atomic="true">
        {spoken}
      </p>
    </div>
  );
}
