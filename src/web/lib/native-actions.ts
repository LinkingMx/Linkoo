import { isNativeApp } from './native-app';

export type NativeActionName = 'ask' | 'voice' | 'call';

export interface NativeActionListener {
  action?(action: NativeActionName): void;
  attach?(files: File[]): void;
}

export const maxAttachmentFiles = 10;
export const maxAttachmentBytes = 90 * 1024 * 1024;

const actionNames: readonly string[] = ['ask', 'voice', 'call'];

export function parseNativeAction(value: unknown): NativeActionName | null {
  if (!value || typeof value !== 'object') return null;
  const action = (value as { action?: unknown }).action;
  return typeof action === 'string' && actionNames.includes(action)
    ? (action as NativeActionName)
    : null;
}

function base64Size(data: string) {
  const padding = data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0;
  return Math.floor((data.length * 3) / 4) - padding;
}

function decodeBase64(data: string) {
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export function decodeAttachments(value: unknown): File[] | null {
  if (!value || typeof value !== 'object') return null;
  const files = (value as { files?: unknown }).files;
  if (!Array.isArray(files) || !files.length || files.length > maxAttachmentFiles) return null;
  let total = 0;
  const entries: Array<{ name: string; type: string; data: string }> = [];
  for (const item of files) {
    if (!item || typeof item !== 'object') return null;
    const { name, type, data } = item as { name?: unknown; type?: unknown; data?: unknown };
    if (typeof name !== 'string' || !name || typeof data !== 'string' || !data) return null;
    total += base64Size(data);
    if (total > maxAttachmentBytes) return null;
    entries.push({ name, type: typeof type === 'string' ? type : '', data });
  }
  try {
    return entries.map(
      (entry) => new File([decodeBase64(entry.data) as BlobPart], entry.name, { type: entry.type }),
    );
  } catch {
    return null;
  }
}

export function createNativeActionBridge() {
  const listeners = new Set<NativeActionListener>();
  let pendingAction: NativeActionName | null = null;
  let pendingFiles: File[] | null = null;

  function dispatchAction(action: NativeActionName) {
    const target = [...listeners].find((listener) => listener.action);
    if (!target?.action) {
      pendingAction = action;
      return;
    }
    target.action(action);
  }

  function dispatchAttach(files: File[]) {
    const target = [...listeners].find((listener) => listener.attach);
    if (!target?.attach) {
      pendingFiles = files;
      return;
    }
    target.attach(files);
  }

  return {
    action(value: unknown) {
      const action = parseNativeAction(value);
      if (action) dispatchAction(action);
    },
    attach(value: unknown) {
      const files = decodeAttachments(value);
      if (files) dispatchAttach(files);
    },
    subscribe(listener: NativeActionListener) {
      listeners.add(listener);
      if (pendingAction && listener.action) {
        const action = pendingAction;
        pendingAction = null;
        listener.action(action);
      }
      if (pendingFiles && listener.attach) {
        const files = pendingFiles;
        pendingFiles = null;
        listener.attach(files);
      }
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

const bridge = createNativeActionBridge();

export function subscribeNativeActions(listener: NativeActionListener) {
  return bridge.subscribe(listener);
}

export function installNativeActions(openChat?: () => void) {
  if (!isNativeApp()) return;
  const target = globalThis as {
    linkooAction?: (value: unknown) => void;
    linkooAttach?: (value: unknown) => void;
  };
  target.linkooAction = (value) => {
    if (!parseNativeAction(value)) return;
    openChat?.();
    bridge.action(value);
  };
  target.linkooAttach = (value) => {
    if (!decodeAttachments(value)) return;
    openChat?.();
    bridge.attach(value);
  };
}
