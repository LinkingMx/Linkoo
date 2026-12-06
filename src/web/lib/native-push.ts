import { useEffect, useSyncExternalStore } from 'react';
import { api, apiResponse, post } from './api';
import { isNativeApp } from './native-app';

export type PushPermission = 'granted' | 'denied' | 'notDetermined';
export type PushEnvironment = 'sandbox' | 'production';

export interface PushResult {
  permission: PushPermission;
  token?: string;
  environment?: PushEnvironment;
}

export interface PushDevice {
  id: string;
  token: string;
  environment: PushEnvironment;
}

export interface PushTarget {
  threadId: string;
  messageId: string;
}

export interface PushStatus {
  available: boolean;
  devices: Array<{ id: string; preview: boolean }>;
}

interface PushWindow {
  webkit?: { messageHandlers?: { linkoo?: { postMessage(message: unknown): void } } };
  linkooPush?: (result: unknown) => void;
  linkooOpenNotification?: (target: unknown) => void;
  linkooPushForget?: () => Promise<void>;
  linkooPushState?: () => { deviceId: string | null };
  linkooPushSet?: (enabled: boolean) => Promise<void>;
  localStorage?: Storage;
}

interface PushSnapshot {
  permission: PushPermission | 'unknown';
  device: PushDevice | null;
}

const hexToken = /^[0-9a-fA-F]{64,200}$/;
const deviceKey = (ownerId: string) => `nod.push.device.${ownerId}`;
const offKey = (ownerId: string) => `nod.push.off.${ownerId}`;
const listeners = new Set<() => void>();
let owner: string | null = null;
let snapshot: PushSnapshot = { permission: 'unknown', device: null };
let registering: Promise<void> | null = null;

function scope() {
  return globalThis as unknown as PushWindow;
}

function storage() {
  try {
    return scope().localStorage ?? null;
  } catch {
    return null;
  }
}

function emit(next: Partial<PushSnapshot>) {
  snapshot = { ...snapshot, ...next };
  for (const listener of listeners) listener();
}

export function parsePushResult(value: unknown): PushResult | null {
  if (!value || typeof value !== 'object') return null;
  const { permission, token, environment } = value as Record<string, unknown>;
  if (permission !== 'granted' && permission !== 'denied' && permission !== 'notDetermined')
    return null;
  const result: PushResult = { permission };
  if (typeof token === 'string' && hexToken.test(token)) result.token = token;
  if (environment === 'sandbox' || environment === 'production') result.environment = environment;
  return result;
}

export function parsePushTarget(value: unknown): PushTarget | null {
  if (!value || typeof value !== 'object') return null;
  const { threadId, messageId } = value as Record<string, unknown>;
  if (typeof threadId !== 'string' || typeof messageId !== 'string' || !threadId || !messageId)
    return null;
  return { threadId, messageId };
}

export function readPushDevice(ownerId: string): PushDevice | null {
  try {
    const value = JSON.parse(storage()?.getItem(deviceKey(ownerId)) ?? 'null') as PushDevice | null;
    if (!value || typeof value.id !== 'string' || typeof value.token !== 'string') return null;
    return value;
  } catch {
    return null;
  }
}

function writePushDevice(ownerId: string, device: PushDevice | null) {
  try {
    if (device) storage()?.setItem(deviceKey(ownerId), JSON.stringify(device));
    else storage()?.removeItem(deviceKey(ownerId));
  } catch {}
  if (owner === ownerId) emit({ device });
}

function pushDisabled(ownerId: string) {
  try {
    return storage()?.getItem(offKey(ownerId)) === '1';
  } catch {
    return false;
  }
}

function setPushDisabled(ownerId: string, off: boolean) {
  try {
    if (off) storage()?.setItem(offKey(ownerId), '1');
    else storage()?.removeItem(offKey(ownerId));
  } catch {}
}

function send(action: 'enable' | 'status') {
  try {
    scope().webkit?.messageHandlers?.linkoo?.postMessage({ type: 'push', action });
  } catch {}
}

export function requestNativePush(ownerId: string) {
  setPushDisabled(ownerId, false);
  send('enable');
}

export function nativePushStatus() {
  send('status');
}

async function register(ownerId: string, result: PushResult) {
  if (!result.token) return;
  const response = await post<{ id: string }>('/api/push/devices', {
    token: result.token,
    environment: result.environment ?? 'production',
    platform: 'ios',
  });
  writePushDevice(ownerId, {
    id: response.id,
    token: result.token,
    environment: result.environment ?? 'production',
  });
}

async function handleResult(ownerId: string, value: unknown) {
  const result = parsePushResult(value);
  if (!result || owner !== ownerId) return;
  emit({ permission: result.permission });
  if (result.permission !== 'granted' || !result.token || pushDisabled(ownerId)) return;
  const run = (registering ?? Promise.resolve()).then(() => register(ownerId, result));
  registering = run.catch(() => {});
  await run.catch(() => {});
}

export async function forgetPushDevice(ownerId: string) {
  const device = readPushDevice(ownerId);
  if (device) {
    const response = await apiResponse(`/api/push/devices/${encodeURIComponent(device.id)}`, {
      method: 'DELETE',
    });
    if (!response.ok && response.status !== 404) throw new Error(`push ${response.status}`);
  }
  writePushDevice(ownerId, null);
}

export async function disableNativePush(ownerId: string) {
  setPushDisabled(ownerId, true);
  await forgetPushDevice(ownerId);
}

export function fetchPushStatus() {
  return api<PushStatus>('/api/push/status');
}

export async function setPushPreview(device: PushDevice, preview: boolean) {
  const response = await apiResponse(`/api/push/devices/${encodeURIComponent(device.id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ preview }),
  });
  if (!response.ok) throw new Error(`push ${response.status}`);
}

export function sendPushTest() {
  return post<unknown>('/api/push/test');
}

export function subscribeNativeFocusMessage(listener: (target: PushTarget | null) => void) {
  if (!isNativeApp()) return () => {};
  const bridge = scope();
  const handler = (value: unknown) => {
    const target = parsePushTarget(value);
    if (target) listener(target);
  };
  bridge.linkooOpenNotification = handler;
  return () => {
    if (bridge.linkooOpenNotification === handler) delete bridge.linkooOpenNotification;
  };
}

export function useNativePush(ownerId: string) {
  useEffect(() => {
    if (!isNativeApp()) return;
    const bridge = scope();
    owner = ownerId;
    emit({ permission: 'unknown', device: readPushDevice(ownerId) });
    const onPush = (value: unknown) => void handleResult(ownerId, value);
    const onForget = () => forgetPushDevice(ownerId).catch(() => writePushDevice(ownerId, null));
    bridge.linkooPush = onPush;
    bridge.linkooPushForget = onForget;
    bridge.linkooPushState = () => ({ deviceId: readPushDevice(ownerId)?.id ?? null });
    bridge.linkooPushSet = async (enabled) => {
      if (enabled) requestNativePush(ownerId);
      else await disableNativePush(ownerId);
    };
    nativePushStatus();
    return () => {
      if (bridge.linkooPush === onPush) delete bridge.linkooPush;
      if (bridge.linkooPushForget === onForget) delete bridge.linkooPushForget;
      delete bridge.linkooPushState;
      delete bridge.linkooPushSet;
      if (owner === ownerId) owner = null;
    };
  }, [ownerId]);
}

export function useNativePushState() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => snapshot,
  );
}
