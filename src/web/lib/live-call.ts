import type { VoiceLiveCallState, VoiceLiveEvent } from '../../shared/voice-live';
import { t } from '../../shared/i18n';

export type LiveCallPhase = VoiceLiveCallState | 'idle' | 'error';
export interface LiveCallState {
  phase: LiveCallPhase;
  sessionId: string;
  error: string;
  muted: boolean;
}
export type LiveCallAction =
  | { type: 'start' }
  | { type: 'session'; sessionId: string }
  | { type: 'connected' }
  | { type: 'event'; event: VoiceLiveEvent }
  | { type: 'fail'; message: string }
  | { type: 'hangup' }
  | { type: 'dismiss' }
  | { type: 'mute'; muted: boolean };

export const CALL_BARS = 32;
const dotLevel = 0.06;
const levelGain = 3;
export const lostConnectionMessage = () => t('Connection lost. Tap to reconnect.');
export const insecureContextMessage = () => t('Live voice needs HTTPS.');
export const voiceLiveEventName = 'nod:voice-live';
export const initialLiveCall: LiveCallState = {
  phase: 'idle',
  sessionId: '',
  error: '',
  muted: false,
};

export function callActive(phase: LiveCallPhase) {
  return phase !== 'idle' && phase !== 'closed' && phase !== 'error';
}

export function liveCallReducer(state: LiveCallState, action: LiveCallAction): LiveCallState {
  switch (action.type) {
    case 'start':
      return { ...initialLiveCall, phase: 'connecting' };
    case 'session':
      return state.phase === 'connecting' ? { ...state, sessionId: action.sessionId } : state;
    case 'connected':
      return state.phase === 'connecting' ? { ...state, phase: 'listening' } : state;
    case 'mute':
      return callActive(state.phase) ? { ...state, muted: action.muted } : state;
    case 'fail':
      return { ...state, phase: 'error', error: action.message, muted: false };
    case 'hangup':
      return state.phase === 'idle' ? state : { ...state, phase: 'closed', muted: false };
    case 'dismiss':
      return initialLiveCall;
    case 'event': {
      const { event } = action;
      if (!state.sessionId || event.sessionId !== state.sessionId) return state;
      if (state.phase === 'closed' || state.phase === 'error') return state;
      if (event.kind === 'state') return { ...state, phase: event.state };
      if (event.kind === 'closed') return { ...state, phase: 'closed', muted: false };
      if (event.kind === 'error')
        return { ...state, phase: 'error', error: event.message, muted: false };
      return state;
    }
  }
}

export interface NativeCallPayload {
  phase?: unknown;
  sessionId?: unknown;
  startedAt?: unknown;
  muted?: unknown;
  message?: unknown;
}

export function nativeCallActions(
  payload: unknown,
  state: Pick<LiveCallState, 'phase' | 'sessionId'>,
): LiveCallAction[] {
  if (!payload || typeof payload !== 'object') return [];
  const { phase, sessionId, muted, message } = payload as NativeCallPayload;
  const actions: LiveCallAction[] = [];
  const idle = !callActive(state.phase);
  const id = typeof sessionId === 'string' ? sessionId : '';
  switch (phase) {
    case 'connecting':
      return idle ? [{ type: 'start' }] : [];
    case 'session':
      if (!id) return [];
      if (idle) actions.push({ type: 'start' });
      if (idle || state.sessionId !== id) actions.push({ type: 'session', sessionId: id });
      return actions;
    case 'connected':
      if (idle) actions.push({ type: 'start' });
      if (id && (idle || state.sessionId !== id)) actions.push({ type: 'session', sessionId: id });
      actions.push({ type: 'connected' });
      return actions;
    case 'muted':
      return typeof muted === 'boolean' ? [{ type: 'mute', muted }] : [];
    case 'ended':
      return idle ? [] : [{ type: 'hangup' }];
    case 'failed':
      return [
        {
          type: 'fail',
          message: typeof message === 'string' && message ? message : lostConnectionMessage(),
        },
      ];
    default:
      return [];
  }
}

export function callStatusText(state: Pick<LiveCallState, 'phase' | 'error' | 'muted'>) {
  switch (state.phase) {
    case 'connecting':
      return t('Connecting…');
    case 'listening':
      return state.muted ? t('Microphone muted') : t('Listening…');
    case 'working':
      return t('Thinking…');
    case 'speaking':
      return t('Speaking…');
    case 'waiting_approval':
      return t('Tap Approve in the chat');
    case 'error':
      return state.error || lostConnectionMessage();
    case 'closed':
      return t('Call ended');
    default:
      return '';
  }
}

export type CallBarMode = 'connecting' | 'working' | 'live' | 'muted' | 'approval' | 'error';

export function callBarVisible(phase: LiveCallPhase) {
  return callActive(phase) || phase === 'error';
}

export function callBarMode(state: Pick<LiveCallState, 'phase' | 'muted'>): CallBarMode {
  if (state.phase === 'error') return 'error';
  if (state.phase === 'connecting') return 'connecting';
  if (state.phase === 'waiting_approval') return 'approval';
  if (state.muted) return 'muted';
  return state.phase === 'working' ? 'working' : 'live';
}

export function formatCallTimer(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function audioLevel(samples: ArrayLike<number>) {
  if (!samples.length) return 0;
  let sum = 0;
  for (const sample of Array.from(samples)) {
    const value = (sample - 128) / 128;
    sum += value * value;
  }
  return Math.min(1, Math.sqrt(sum / samples.length) * levelGain);
}

export function pushLevel(levels: readonly number[], level: number, count = CALL_BARS) {
  return [...levels, Math.min(1, Math.max(0, level))].slice(-count);
}

export function barHeights(levels: readonly number[], count = CALL_BARS) {
  const recent = levels.slice(-count);
  const padded = [...Array<number>(count - recent.length).fill(0), ...recent];
  return padded.map((level) => (level < dotLevel ? 0 : level));
}

const callStates: readonly string[] = [
  'connecting',
  'listening',
  'working',
  'speaking',
  'waiting_approval',
  'closed',
];

export function parseVoiceLiveMessage(data: unknown): VoiceLiveEvent | null {
  if (!data || typeof data !== 'object') return null;
  const { type, event } = data as { type?: unknown; event?: unknown };
  if (type !== 'voiceLive' || !event || typeof event !== 'object') return null;
  const value = event as Record<string, unknown>;
  if (typeof value.sessionId !== 'string' || !value.sessionId) return null;
  const sessionId = value.sessionId;
  switch (value.kind) {
    case 'state':
      return typeof value.state === 'string' && callStates.includes(value.state)
        ? { sessionId, kind: 'state', state: value.state as VoiceLiveCallState }
        : null;
    case 'transcript':
      return (value.role === 'user' || value.role === 'assistant') && typeof value.text === 'string'
        ? { sessionId, kind: 'transcript', role: value.role, text: value.text }
        : null;
    case 'error':
      return typeof value.message === 'string'
        ? { sessionId, kind: 'error', message: value.message }
        : null;
    case 'closed':
      return {
        sessionId,
        kind: 'closed',
        reason: typeof value.reason === 'string' ? value.reason : '',
      };
    default:
      return null;
  }
}
