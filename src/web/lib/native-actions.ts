import { fileBytes } from '../../shared/files';
import { isNativeApp } from './native-app';

export type NativeActionName = 'ask' | 'voice' | 'call';

export interface AttachmentRejections {
  overCount: number;
  overSize: number;
  unreadable: number;
}

export interface NativeAttachments {
  files: File[];
  rejected: AttachmentRejections;
}

export interface NativeActionListener {
  action?(action: NativeActionName): void;
  attach?(attachments: NativeAttachments): void;
}

export const maxAttachmentFiles = 10;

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

export function decodeAttachments(value: unknown): NativeAttachments | null {
  if (!value || typeof value !== 'object') return null;
  const items = (value as { files?: unknown }).files;
  if (!Array.isArray(items) || !items.length) return null;
  const files: File[] = [];
  const rejected = { overCount: 0, overSize: 0, unreadable: 0 };
  let total = 0;
  for (const item of items) {
    const { name, type, data } = (item ?? {}) as { name?: unknown; type?: unknown; data?: unknown };
    if (typeof name !== 'string' || !name || typeof data !== 'string' || !data) {
      rejected.unreadable++;
      continue;
    }
    const size = base64Size(data);
    if (files.length >= maxAttachmentFiles) rejected.overCount++;
    else if (total + size > fileBytes) rejected.overSize++;
    else {
      try {
        files.push(
          new File([decodeBase64(data) as BlobPart], name, {
            type: typeof type === 'string' ? type : '',
          }),
        );
        total += size;
      } catch {
        rejected.unreadable++;
      }
    }
  }
  return { files, rejected };
}

export function createNativeActionBridge() {
  const listeners = new Set<NativeActionListener>();
  let pendingAction: NativeActionName | null = null;
  let pendingAttachments: NativeAttachments | null = null;

  function dispatchAction(action: NativeActionName) {
    const target = [...listeners].find((listener) => listener.action);
    if (!target?.action) {
      pendingAction = action;
      return;
    }
    target.action(action);
  }

  function dispatchAttach(attachments: NativeAttachments) {
    const target = [...listeners].find((listener) => listener.attach);
    if (!target?.attach) {
      const { files, rejected } = attachments;
      const earlier = pendingAttachments;
      pendingAttachments = earlier
        ? {
            files: [...earlier.files, ...files],
            rejected: {
              overCount: earlier.rejected.overCount + rejected.overCount,
              overSize: earlier.rejected.overSize + rejected.overSize,
              unreadable: earlier.rejected.unreadable + rejected.unreadable,
            },
          }
        : attachments;
      return;
    }
    target.attach(attachments);
  }

  return {
    action(value: unknown) {
      const action = parseNativeAction(value);
      if (action) dispatchAction(action);
    },
    attach: dispatchAttach,
    subscribe(listener: NativeActionListener) {
      listeners.add(listener);
      if (pendingAction && listener.action) {
        const action = pendingAction;
        pendingAction = null;
        listener.action(action);
      }
      if (pendingAttachments && listener.attach) {
        const attachments = pendingAttachments;
        pendingAttachments = null;
        listener.attach(attachments);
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
    const attachments = decodeAttachments(value);
    if (!attachments) return;
    openChat?.();
    bridge.attach(attachments);
  };
}
