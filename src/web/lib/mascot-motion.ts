import { useSyncExternalStore } from 'react';
import { readUiPreference, writeUiPreference } from './ui-preferences';

const changeEvent = 'nod:mascot-motion';

export function mascotAnimated() {
  return typeof window !== 'undefined' && readUiPreference('nod.mascot-motion') === 'full';
}

export function applyMascotMotion() {
  document.documentElement.dataset.mascotMotion = mascotAnimated() ? 'full' : 'still';
}

export function setMascotAnimated(animated: boolean) {
  writeUiPreference('nod.mascot-motion', animated ? 'full' : 'still');
  applyMascotMotion();
  window.dispatchEvent(new Event(changeEvent));
}

function subscribe(listener: () => void) {
  window.addEventListener(changeEvent, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(changeEvent, listener);
    window.removeEventListener('storage', listener);
  };
}

export function useMascotAnimated() {
  return useSyncExternalStore(subscribe, mascotAnimated, () => false);
}
