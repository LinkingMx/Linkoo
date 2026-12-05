import type { RealtimeVoiceProvider } from '../../ports/realtime-voice.ts';
import { RealtimeVoiceError } from '../../ports/realtime-voice.ts';

export function createCodexRealtimeVoice(_options: {
  command?: string;
  codexHome: string;
  workRoot: string;
  env?: Record<string, string | undefined>;
  log?: (event: string, detail?: Record<string, unknown>) => void;
}): RealtimeVoiceProvider {
  const unavailable = () => new RealtimeVoiceError('Live voice is not installed.', 501);
  return {
    id: 'codex',
    available: () => false,
    account: async () => ({ state: 'unavailable' }),
    signIn: async () => {
      throw unavailable();
    },
    cancelSignIn: async () => {},
    signOut: async () => {},
    start: async () => {
      throw unavailable();
    },
    close: async () => {},
  };
}
