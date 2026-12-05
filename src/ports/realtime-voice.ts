import type { VoiceLiveAccount, VoiceLiveVoice } from '../shared/voice-live.ts';

export class RealtimeVoiceError extends Error {
  constructor(
    message: string,
    readonly statusCode = 502,
  ) {
    super(message);
  }
}

export type RealtimeVoiceEvent =
  | { type: 'transcript'; role: 'user' | 'assistant'; text: string; final: boolean }
  | { type: 'speech_started' }
  | { type: 'closed'; reason: string }
  | { type: 'error'; message: string };

export interface RealtimeDelegation {
  callId: string;
  request: string;
  signal: AbortSignal;
}

export interface RealtimeVoiceStartOptions {
  sdpOffer: string;
  voice: VoiceLiveVoice;
  instructions: string;
  delegate(delegation: RealtimeDelegation): Promise<string>;
  onEvent(event: RealtimeVoiceEvent): void;
  signal?: AbortSignal;
}

export interface RealtimeVoiceSession {
  id: string;
  sdpAnswer: string;
  speak(text: string): Promise<void>;
  stop(): Promise<void>;
}

export interface RealtimeVoiceProvider {
  id: string;
  available(): boolean;
  account(signal?: AbortSignal): Promise<VoiceLiveAccount>;
  signIn(signal?: AbortSignal): Promise<VoiceLiveAccount>;
  cancelSignIn(): Promise<void>;
  signOut(): Promise<void>;
  start(options: RealtimeVoiceStartOptions): Promise<RealtimeVoiceSession>;
  close(): Promise<void>;
}
