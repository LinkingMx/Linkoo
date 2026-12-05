import { useSyncExternalStore } from 'react';
import { touchKeyboard } from '../lib/composer-editor';

const KEYBOARD_MIN_INSET = 120;

export function keyboardInset(layoutHeight: number, visualHeight: number, offsetTop = 0) {
  const covered = layoutHeight - visualHeight;
  return {
    inset: Math.max(0, Math.round(covered - offsetTop)),
    open: covered > KEYBOARD_MIN_INSET,
  };
}

const listeners = new Set<() => void>();
let open = false;
let installed = false;

function measure() {
  const viewport = typeof window === 'undefined' ? undefined : window.visualViewport;
  if (!viewport || !touchKeyboard() || viewport.scale > 1.01)
    return { height: 0, top: 0, inset: 0, open: false };
  const layoutHeight = document.documentElement.clientHeight || window.innerHeight;
  return {
    height: viewport.height,
    top: viewport.offsetTop,
    ...keyboardInset(layoutHeight, viewport.height, viewport.offsetTop),
  };
}

function apply() {
  const root = document.documentElement;
  const next = measure();
  if (!next.open && !open && !root.style.getPropertyValue('--app-height')) return;
  if (next.open) {
    root.style.setProperty('--app-height', `${next.height}px`);
    root.style.setProperty('--app-top', `${next.top}px`);
    root.style.setProperty('--keyboard-inset', `${next.inset}px`);
    root.dataset.keyboard = 'open';
    if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
  } else {
    root.style.removeProperty('--app-height');
    root.style.removeProperty('--app-top');
    root.style.removeProperty('--keyboard-inset');
    delete root.dataset.keyboard;
  }
  if (next.open !== open) {
    open = next.open;
    for (const listener of listeners) listener();
  }
}

export function installKeyboardViewport() {
  const viewport = typeof window === 'undefined' ? undefined : window.visualViewport;
  if (installed || !viewport) return;
  installed = true;
  viewport.addEventListener('resize', apply);
  viewport.addEventListener('scroll', apply);
  window.addEventListener('orientationchange', apply);
}

export function keyboardOpen() {
  return open;
}

export function subscribeKeyboard(change: () => void) {
  listeners.add(change);
  return () => {
    listeners.delete(change);
  };
}

export function useKeyboardOpen() {
  return useSyncExternalStore(subscribeKeyboard, keyboardOpen, () => false);
}
