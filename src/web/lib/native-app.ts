export type HapticStyle =
  'light' | 'medium' | 'heavy' | 'soft' | 'rigid' | 'selection' | 'success' | 'warning' | 'error';

interface NativeBridge {
  postMessage(message: unknown): void;
}

function scope() {
  return globalThis as {
    navigator?: { userAgent?: string };
    webkit?: { messageHandlers?: { linkoo?: NativeBridge } };
  };
}

export function isNativeApp() {
  return /\bLinkooApp\/1\b/.test(scope().navigator?.userAgent ?? '');
}

export function postNative(message: unknown) {
  try {
    scope().webkit?.messageHandlers?.linkoo?.postMessage(message);
  } catch {
    return;
  }
}

export function haptic(style: HapticStyle) {
  try {
    scope().webkit?.messageHandlers?.linkoo?.postMessage({ type: 'haptic', style });
  } catch {
    return;
  }
}
