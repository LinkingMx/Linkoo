export const voiceLiveVoices = [
  'tinta',
  'miko',
  'rio',
  'juniper',
  'cove',
  'sol',
  'selva',
  'bubbie',
  'marin',
  'ember',
  'breeze',
  'maple',
  'spruce',
  'vale',
  'arbor',
  'aube',
  'haetsal',
  'hanul',
  'himari',
  'leher',
  'neer',
  'porto',
  'rindo',
  'rivage',
  'sonna',
  'viola',
] as const;
export type VoiceLiveVoice = (typeof voiceLiveVoices)[number];
export const defaultVoiceLiveVoice: VoiceLiveVoice = 'tinta';

export type VoiceLiveAccountState = 'signed_out' | 'signing_in' | 'ready' | 'unavailable';
export interface VoiceLiveAccount {
  state: VoiceLiveAccountState;
  email?: string;
  plan?: string;
  verificationUrl?: string;
  userCode?: string;
  reason?: string;
}

export interface VoiceLiveStatus {
  enabled: boolean;
  ready: boolean;
  account: VoiceLiveAccount;
  voice: VoiceLiveVoice;
  voices: readonly VoiceLiveVoice[];
}

export interface VoiceLiveStartInput {
  sdp: string;
  voice?: VoiceLiveVoice;
}
export interface VoiceLiveStartResult {
  sessionId: string;
  sdp: string;
}
export interface VoiceLiveStopInput {
  sessionId: string;
}
export interface VoiceLiveVoiceInput {
  voice: VoiceLiveVoice;
}

export type VoiceLiveCallState =
  | 'connecting'
  | 'listening'
  | 'working'
  | 'speaking'
  | 'waiting_approval'
  | 'closed';

export type VoiceLiveEvent =
  | { sessionId: string; kind: 'state'; state: VoiceLiveCallState }
  | { sessionId: string; kind: 'transcript'; role: 'user' | 'assistant'; text: string }
  | { sessionId: string; kind: 'error'; message: string }
  | { sessionId: string; kind: 'closed'; reason: string };
