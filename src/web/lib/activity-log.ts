import { useEffect, useRef, useState } from 'react';
import { t } from '../../shared/i18n';
import { idleWords } from '../components/live-line';
import { displayLocale } from './date-format';
import { useMascotAnimated } from './mascot-motion';
import { ERROR_TEXT, type AvatarInput, type AvatarMood, type AvatarState } from './avatar-state';

export type LogLine = { tag: string; text: string; at: number };

export const LOG_MAX = 8;
export const LOG_SHOWN = 4;
export const RECEIPT_TEXT = t('Got your message. I’ll read it after this step.');
const WORD_ROTATE_MS = 3000;

export function appendLine(lines: readonly LogLine[], line: LogLine, max = LOG_MAX): LogLine[] {
  const last = lines[lines.length - 1];
  if (last && last.tag === line.tag && last.text === line.text) return lines.slice();
  return [...lines, line].slice(-max);
}

export function replaceLast(lines: readonly LogLine[], line: LogLine): LogLine[] {
  return [...lines.slice(0, -1), line];
}

export function pickWord(words: readonly string[], seed: string, step = 0): string {
  let hash = 5381;
  for (let index = 0; index < seed.length; index++) {
    hash = (hash * 33 + seed.charCodeAt(index)) >>> 0;
  }
  return words[(hash + step) % words.length]!;
}

export function lineFor(
  mood: AvatarMood,
  status: string | undefined,
  word: string,
  at = Date.now(),
): LogLine | null {
  switch (mood) {
    case 'thinking':
      return { tag: '··', text: word, at };
    case 'working':
      return { tag: '→', text: status ?? t('Working'), at };
    case 'typing':
      return { tag: '✎', text: t('Writing the reply'), at };
    case 'waiting':
      return { tag: '?', text: status ?? t('Waiting for you'), at };
    case 'done':
      return { tag: 'ok', text: t('Done'), at };
    case 'error':
      return { tag: '!!', text: ERROR_TEXT, at };
    case 'offline':
      return { tag: '!!', text: t('Offline'), at };
    default:
      return null;
  }
}

export function clockLabel(line: LogLine | undefined) {
  if (!line) return '--:--';
  return new Intl.DateTimeFormat(displayLocale('en-GB'), {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(line.at);
}

export function useActivityLog(input: AvatarInput, avatar: AvatarState) {
  const [lines, setLines] = useState<LogLine[]>([]);
  const memory = useRef({ mood: '' as AvatarMood | '', status: '', received: false, rotation: 0 });
  const seed = input.turns[0]?.id ?? '';
  const seedRef = useRef(seed);
  seedRef.current = seed;
  const received = input.activity.some((item) => !item.background && item.received);
  const { mood, status } = avatar;
  const motion = useMascotAnimated();

  useEffect(() => {
    const seen = memory.current;
    const entries: LogLine[] = [];
    if (seen.mood === '' && mood !== 'offline') {
      entries.push({ tag: 'ok', text: t('Connected'), at: Date.now() });
      if (mood === 'idle')
        entries.push({ tag: '··', text: t('Ready when you are'), at: Date.now() });
    } else if (seen.mood === 'offline' && mood !== 'offline') {
      entries.push({ tag: 'ok', text: t('Connected'), at: Date.now() });
    }
    if (
      mood === 'idle' &&
      (seen.mood === 'error' || seen.mood === 'done' || seen.mood === 'offline')
    ) {
      entries.push({ tag: '··', text: t('Ready when you are'), at: Date.now() });
    }
    if (received && !seen.received) entries.push({ tag: 'in', text: RECEIPT_TEXT, at: Date.now() });
    if (mood !== seen.mood || (status ?? '') !== seen.status) {
      if (mood === 'thinking' && seen.mood !== 'thinking') seen.rotation = 0;
      const word = motion ? pickWord(idleWords, seedRef.current, seen.rotation) : t('Thinking');
      const entry = lineFor(mood, status, word);
      if (entry) entries.push(entry);
    }
    seen.mood = mood;
    seen.status = status ?? '';
    seen.received = received;
    if (entries.length)
      setLines((current) => entries.reduce((acc, line) => appendLine(acc, line), current));
  }, [mood, status, received, motion]);

  useEffect(() => {
    if (!motion || mood !== 'thinking') return;
    const timer = setInterval(() => {
      const seen = memory.current;
      seen.rotation += 1;
      const entry = lineFor(
        'thinking',
        undefined,
        pickWord(idleWords, seedRef.current, seen.rotation),
      );
      if (!entry) return;
      setLines((current) => {
        const last = current[current.length - 1];
        return last?.tag === '··' ? replaceLast(current, entry) : appendLine(current, entry);
      });
    }, WORD_ROTATE_MS);
    return () => clearInterval(timer);
  }, [mood, motion]);

  return { lines: lines.slice(-LOG_SHOWN), clock: clockLabel(lines[lines.length - 1]) };
}
