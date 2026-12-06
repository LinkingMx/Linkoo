export type PushKind = 'approval' | 'question' | 'reply' | 'failed' | 'schedule' | 'nudge' | 'test';

export interface PushDevice {
  token: string;
  platform: 'ios';
  environment: 'sandbox' | 'production';
}

export interface PushNotification {
  kind: PushKind;
  body: string;
  threadId?: string;
  messageId?: string | null;
}

export type PushResult = { ok: true } | { ok: false; unregistered: boolean; reason: string };

export interface PushProvider {
  available(): boolean;
  send(device: PushDevice, notification: PushNotification): Promise<PushResult>;
}
