import { readFileSync } from 'node:fs';
import { connect, constants, type ClientHttp2Session } from 'node:http2';
import type { PushDevice, PushNotification, PushProvider, PushResult } from '../../ports/push.ts';
import { createProviderTokens, parsePrivateKey } from './token.ts';

const hosts = {
  production: 'https://api.push.apple.com',
  sandbox: 'https://api.sandbox.push.apple.com',
};
const requestTimeoutMs = 10_000;
const replyKinds = new Set(['reply', 'question', 'failed', 'nudge', 'schedule']);
const unregisteredReasons = new Set(['BadDeviceToken', 'Unregistered']);

type Environment = Record<string, string | undefined>;

function readKey(env: Environment) {
  const inline = env.NOD_APNS_KEY?.trim();
  if (inline) return parsePrivateKey(inline);
  const file = env.NOD_APNS_KEY_FILE?.trim();
  if (!file) return undefined;
  try {
    return parsePrivateKey(readFileSync(file, 'utf8'));
  } catch {
    return undefined;
  }
}

export function createApnsPush(
  env: Environment,
  options: { authorities?: typeof hosts; now?: () => number } = {},
): PushProvider {
  const key = readKey(env);
  const keyId = env.NOD_APNS_KEY_ID?.trim();
  const teamId = env.NOD_APNS_TEAM_ID?.trim();
  const topic = env.NOD_APNS_TOPIC?.trim() || 'mx.linking.linkoo';
  const authorities = options.authorities ?? hosts;
  const tokens =
    key && keyId && teamId ? createProviderTokens(key, keyId, teamId, options.now) : undefined;
  const sessions = new Map<string, ClientHttp2Session>();

  function session(authority: string) {
    const existing = sessions.get(authority);
    if (existing && !existing.closed && !existing.destroyed) return existing;
    const created = connect(authority);
    const drop = () => {
      if (sessions.get(authority) === created) sessions.delete(authority);
      if (!created.destroyed) created.destroy();
    };
    created.on('error', drop);
    created.on('close', drop);
    created.on('goaway', drop);
    created.unref();
    sessions.set(authority, created);
    return created;
  }

  function request(device: PushDevice, payload: string, jwt: string) {
    return new Promise<{ status: number; reason: string }>((resolve, reject) => {
      const stream = session(authorities[device.environment]).request({
        ':method': 'POST',
        ':path': `/3/device/${device.token}`,
        authorization: `bearer ${jwt}`,
        'apns-topic': topic,
        'apns-push-type': 'alert',
        'apns-priority': '10',
        'content-type': 'application/json',
      });
      let status = 0;
      let received = '';
      const timer = setTimeout(() => {
        stream.close(constants.NGHTTP2_CANCEL);
        reject(new Error('timeout'));
      }, requestTimeoutMs);
      stream.setEncoding('utf8');
      stream.on('response', (headers) => {
        status = Number(headers[':status']);
      });
      stream.on('data', (chunk: string) => {
        if (received.length < 2048) received += chunk;
      });
      stream.on('error', (error) => {
        clearTimeout(timer);
        reject(error);
      });
      stream.on('end', () => {
        clearTimeout(timer);
        let reason = '';
        try {
          reason = String((JSON.parse(received) as { reason?: unknown }).reason ?? '');
        } catch {}
        resolve({ status, reason });
      });
      stream.end(payload);
    });
  }

  async function send(device: PushDevice, notification: PushNotification): Promise<PushResult> {
    if (!tokens) return { ok: false, unregistered: false, reason: 'unavailable' };
    const payload = JSON.stringify({
      aps: {
        alert: { title: 'Linkoo', body: notification.body },
        sound: 'default',
        ...(notification.threadId ? { 'thread-id': notification.threadId } : {}),
        ...(notification.threadId && replyKinds.has(notification.kind)
          ? { category: 'LINKOO_REPLY' }
          : {}),
      },
      linkoo: {
        kind: notification.kind,
        threadId: notification.threadId ?? null,
        messageId: notification.messageId ?? null,
      },
    });
    try {
      let response = await request(device, payload, tokens.current());
      if (response.status === 403 && response.reason === 'ExpiredProviderToken')
        response = await request(device, payload, tokens.current(true));
      if (response.status === 200) return { ok: true };
      return {
        ok: false,
        unregistered: response.status === 410 || unregisteredReasons.has(response.reason),
        reason: response.reason || `status_${response.status}`,
      };
    } catch (error) {
      return {
        ok: false,
        unregistered: false,
        reason: error instanceof Error && error.message === 'timeout' ? 'timeout' : 'connection',
      };
    }
  }

  return { available: () => Boolean(tokens), send };
}
