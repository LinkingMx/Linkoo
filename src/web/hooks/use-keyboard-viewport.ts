import { useSyncExternalStore } from 'react';

export function keyboardOpen() {
  return false;
}

export function subscribeKeyboard(change: () => void) {
  void change;
  return () => {};
}

export function useKeyboardOpen() {
  return useSyncExternalStore(subscribeKeyboard, keyboardOpen, () => false);
}
