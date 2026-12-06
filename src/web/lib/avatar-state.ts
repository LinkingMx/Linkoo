import { useEffect, useRef, useState } from 'react';
import { t } from '../../shared/i18n';
import type { Activity, Task, Turn } from '../../shared/contracts';

export type AvatarMood =
  'idle' | 'thinking' | 'working' | 'typing' | 'waiting' | 'done' | 'error' | 'offline';
export type AvatarState = { mood: AvatarMood; status?: string };
export type AvatarInput = {
  connected: boolean;
  activity: readonly Activity[];
  turns: readonly Turn[];
  tasks: readonly Task[];
  streaming: boolean;
  pendingApproval: boolean;
};

const HOLD_MS = 1200;
const DONE_MS = 1600;
const ERROR_MS = 6000;
const ERROR_FRESH_MS = 60_000;
export const ERROR_TEXT = t('Something went wrong');
// 22 chars + 2-char mood prefix at 11px mono (+0.08em tracking) fits the 210px id column.
export const PILL_MAX_CHARS = 22;

/** Clamp a status label to `max` chars (ellipsis included), preferring a word boundary. */
export function clampPillLabel(text: string, max = PILL_MAX_CHARS): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const head = clean.slice(0, max - 1);
  const cut = clean[max - 1] === ' ' ? max - 1 : head.lastIndexOf(' ');
  const base = (cut >= Math.floor(max / 2) ? head.slice(0, cut) : head).trimEnd();
  return `${base}…`;
}

const rank: Record<AvatarMood, number> = {
  idle: 0,
  done: 1,
  thinking: 2,
  typing: 3,
  working: 4,
  waiting: 5,
  error: 6,
  offline: 7,
};

const busy = (mood: AvatarMood) => mood === 'thinking' || mood === 'working' || mood === 'typing';

function describeWork(item: Activity) {
  const step = item.step?.trim();
  return step || (item.site && t('Using {site}', { site: item.site })) || item.tool || t('Working');
}

export function deriveAvatarState(input: AvatarInput, now = Date.now()): AvatarState {
  if (!input.connected) return { mood: 'offline', status: t('Offline') };
  const newest = input.turns[0];
  const failedAt = Date.parse(newest?.finishedAt ?? newest?.createdAt ?? '');
  if (newest?.status === 'failed' && !(now - failedAt > ERROR_FRESH_MS))
    return { mood: 'error', status: ERROR_TEXT };
  if (
    newest?.status === 'waiting' ||
    input.pendingApproval ||
    input.tasks.some((task) => task.status === 'needs_you')
  ) {
    return {
      mood: 'waiting',
      status: input.pendingApproval ? t('Needs your OK') : t('Waiting for you'),
    };
  }
  const live = input.activity.filter((item) => !item.background);
  const tool = live.find((item) => item.doing === 'tool');
  if (tool) return { mood: 'working', status: describeWork(tool) };
  if (input.streaming) return { mood: 'typing' };
  if (live.some((item) => item.doing === 'queued' || item.doing === 'model')) {
    return { mood: 'thinking', status: t('Thinking') };
  }
  return { mood: 'idle' };
}

export function useAvatarState(input: AvatarInput): AvatarState {
  const target = deriveAvatarState(input);
  const latest = useRef(target);
  latest.current = target;
  const [shown, setShown] = useState<AvatarMood>(target.mood);
  const shownRef = useRef<AvatarMood>(target.mood);
  const since = useRef(Date.now());
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    clearTimeout(timer.current);
    const commit = (mood: AvatarMood) => {
      shownRef.current = mood;
      since.current = Date.now();
      setShown(mood);
      if (mood === 'done') {
        timer.current = setTimeout(() => commit('idle'), DONE_MS);
      }
      if (mood === 'error') {
        timer.current = setTimeout(() => commit('idle'), ERROR_MS);
      }
    };
    const current = shownRef.current;
    const mood = latest.current.mood;
    if (mood === current) {
      if (mood === 'error') timer.current = setTimeout(() => commit('idle'), ERROR_MS);
      return;
    }
    if (mood === 'idle' && current === 'done') {
      timer.current = setTimeout(() => commit('idle'), DONE_MS);
      return;
    }
    const next: AvatarMood = mood === 'idle' && busy(current) ? 'done' : mood;
    const immediate = current === 'done' || rank[next] > rank[current];
    const wait = immediate ? 0 : Math.max(0, HOLD_MS - (Date.now() - since.current));
    if (wait === 0) commit(next);
    else timer.current = setTimeout(() => commit(next), wait);
  }, [target.mood]);

  useEffect(() => () => clearTimeout(timer.current), []);

  return shown === target.mood ? target : { mood: shown };
}
