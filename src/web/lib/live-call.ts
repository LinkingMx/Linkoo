import type { VoiceLiveCallState, VoiceLiveEvent } from '../../shared/voice-live';
import type { AvatarState } from './avatar-state';

export type LiveCallPhase = VoiceLiveCallState | 'idle' | 'error';
export interface TranscriptLine {
  id: number;
  role: 'user' | 'assistant';
  text: string;
}
export interface LiveCallState {
  phase: LiveCallPhase;
  sessionId: string;
  error: string;
  transcript: readonly TranscriptLine[];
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

export const TRANSCRIPT_LINES = 6;
export const lostConnectionMessage = 'Se perdió la conexión. Toca para reconectar.';
export const insecureContextMessage = 'La voz en vivo necesita HTTPS.';
export const voiceLiveEventName = 'nod:voice-live';
export const initialLiveCall: LiveCallState = {
  phase: 'idle',
  sessionId: '',
  error: '',
  transcript: [],
  muted: false,
};

let nextLine = 0;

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
      const text = event.text.trim();
      if (!text) return state;
      const line = { id: nextLine++, role: event.role, text };
      return { ...state, transcript: [...state.transcript, line].slice(-TRANSCRIPT_LINES) };
    }
  }
}

export function callAvatar(state: Pick<LiveCallState, 'phase'>): AvatarState {
  switch (state.phase) {
    case 'connecting':
      return { mood: 'thinking', status: 'Conectando' };
    case 'working':
      return { mood: 'working', status: 'Pensando' };
    case 'speaking':
      return { mood: 'typing' };
    case 'waiting_approval':
      return { mood: 'waiting', status: 'Necesita tu OK' };
    case 'error':
      return { mood: 'error' };
    case 'closed':
      return { mood: 'offline' };
    default:
      return { mood: 'idle' };
  }
}

export function callStatusText(state: Pick<LiveCallState, 'phase' | 'error' | 'muted'>) {
  switch (state.phase) {
    case 'connecting':
      return 'Conectando…';
    case 'listening':
      return state.muted ? 'Micrófono silenciado' : 'Escuchando…';
    case 'working':
      return 'Pensando…';
    case 'speaking':
      return 'Hablando…';
    case 'waiting_approval':
      return 'Toca Aprobar en el chat';
    case 'error':
      return state.error || lostConnectionMessage;
    case 'closed':
      return 'Llamada terminada';
    default:
      return '';
  }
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
