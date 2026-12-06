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

export const keyboardDefaultDuration = 280;
export const keyboardDefaultEase = 'cubic-bezier(0.38, 0.7, 0.125, 1)';
const HINT_TTL = 1500;
const FOLLOW_GAP = 48;

export type KeyboardHint = { duration: number; ease: string; at: number };

export function keyboardTiming(hint: KeyboardHint | null, now: number, reduceMotion = false) {
  if (reduceMotion) return { duration: 0, ease: keyboardDefaultEase };
  if (!hint || now - hint.at > HINT_TTL || !(hint.duration > 0))
    return { duration: keyboardDefaultDuration, ease: keyboardDefaultEase };
  return {
    duration: Math.min(600, Math.max(120, Math.round(hint.duration))),
    ease: hint.ease || keyboardDefaultEase,
  };
}

export function keyboardTarget(open: boolean, layoutHeight: number, visualHeight: number) {
  return Math.round(open ? visualHeight : layoutHeight);
}

export function nativeKeyboardTarget(fullHeight: number, keyboardHeight: number) {
  return Math.max(0, Math.round(fullHeight - Math.max(0, keyboardHeight)));
}

export function pinnedToBottom(
  scrollHeight: number,
  scrollTop: number,
  clientHeight: number,
  slack = 48,
) {
  return scrollHeight - scrollTop - clientHeight <= slack;
}

export function isContinuous(now: number, lastEvent: number) {
  return now - lastEvent < FOLLOW_GAP;
}

const listeners = new Set<() => void>();
let open = false;
let installed = false;
let hint: KeyboardHint | null = null;
let lastEvent = 0;
let motionTimer: ReturnType<typeof setTimeout> | undefined;
let frame = 0;
let closing = false;
let pinned: HTMLElement | null = null;
let fullHeight = 0;
let nativeUntil = 0;
let nativeDriven = false;
let restSafe = 0;

function measure() {
  const viewport = typeof window === 'undefined' ? undefined : window.visualViewport;
  if (!viewport || !touchKeyboard() || viewport.scale > 1.01)
    return { height: 0, top: 0, inset: 0, open: false, layout: 0 };
  const layoutHeight = document.documentElement.clientHeight || window.innerHeight;
  return {
    height: viewport.height,
    top: viewport.offsetTop,
    layout: layoutHeight,
    ...keyboardInset(layoutHeight, viewport.height, viewport.offsetTop),
  };
}

function restingHeight() {
  const frame = document.querySelector<HTMLElement>('.workspace-frame');
  if (frame && document.documentElement.dataset.keyboard !== 'open')
    restSafe = parseFloat(getComputedStyle(frame).paddingBottom) || 0;
  return Math.max(0, fullHeight - restSafe);
}

function reducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

function stopPin() {
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
  pinned = null;
}

function startPin() {
  stopPin();
  const element = document.querySelector<HTMLElement>('.conversation-scroll');
  if (!element || !pinnedToBottom(element.scrollHeight, element.scrollTop, element.clientHeight))
    return;
  pinned = element;
  const step = () => {
    if (!pinned) return;
    pinned.scrollTop = pinned.scrollHeight;
    frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
}

function finish() {
  const root = document.documentElement;
  motionTimer = undefined;
  nativeUntil = 0;
  stopPin();
  delete root.dataset.keyboardMotion;
  if (closing) {
    closing = false;
    root.style.removeProperty('--app-height');
    root.style.removeProperty('--app-top');
    root.style.removeProperty('--keyboard-inset');
    delete root.dataset.keyboard;
  }
}

function schedule(duration: number) {
  if (motionTimer) clearTimeout(motionTimer);
  motionTimer = setTimeout(finish, duration + 60);
}

function setHeight(root: HTMLElement, height: number, top: number, inset: number) {
  root.style.setProperty('--app-height', `${height}px`);
  root.style.setProperty('--app-top', `${top}px`);
  root.style.setProperty('--keyboard-inset', `${inset}px`);
}

function apply() {
  const root = document.documentElement;
  const next = measure();
  const now = performance.now();
  const wasShown = root.dataset.keyboard === 'open';
  if (!next.open && !wasShown) {
    if (next.layout) fullHeight = window.innerHeight || next.layout;
    restingHeight();
    return;
  }
  if (nativeDriven || now < nativeUntil) {
    if (!nativeDriven) root.style.setProperty('--app-top', `${next.open ? next.top : 0}px`);
    if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
    return;
  }
  const continuous = isContinuous(now, lastEvent);
  lastEvent = now;
  if (next.open) {
    const timing = keyboardTiming(hint, Date.now(), reducedMotion());
    const animate = timing.duration > 0 && !continuous;
    closing = false;
    root.style.setProperty('--keyboard-duration', `${timing.duration}ms`);
    root.style.setProperty('--keyboard-ease', timing.ease);
    const moving = !wasShown || root.dataset.keyboardMotion !== undefined;
    if (animate && moving) {
      root.dataset.keyboardMotion = 'open';
      startPin();
      schedule(timing.duration);
    } else if (continuous && root.dataset.keyboardMotion) {
      root.dataset.keyboardMotion = 'follow';
      startPin();
      schedule(timing.duration);
    }
    setHeight(root, keyboardTarget(true, next.layout, next.height), next.top, next.inset);
    root.dataset.keyboard = 'open';
    if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
  } else if (!closing) {
    const timing = keyboardTiming(hint, Date.now(), reducedMotion());
    const layout = fullHeight || document.documentElement.clientHeight || window.innerHeight;
    root.style.setProperty('--keyboard-duration', `${timing.duration}ms`);
    root.style.setProperty('--keyboard-ease', timing.ease);
    closing = true;
    if (timing.duration > 0) {
      root.dataset.keyboardMotion = 'close';
      stopPin();
      setHeight(root, keyboardTarget(false, layout, 0) - restSafe, 0, 0);
      schedule(timing.duration);
    } else {
      finish();
    }
  }
  if (next.open !== open) {
    open = next.open;
    for (const listener of listeners) listener();
  }
}

export function nativeKeyboard(change: { height: number; duration: number }) {
  const root = document.documentElement;
  if (!touchKeyboard()) return;
  const opening = change.height > KEYBOARD_MIN_INSET;
  const wasShown = root.dataset.keyboard === 'open';
  if (!opening && !wasShown) return;
  nativeDriven = true;
  if (!wasShown) {
    fullHeight = window.innerHeight || document.documentElement.clientHeight;
    restingHeight();
  }
  const timing = keyboardTiming(
    { duration: change.duration, ease: keyboardDefaultEase, at: Date.now() },
    Date.now(),
    reducedMotion(),
  );
  root.style.setProperty('--keyboard-duration', `${timing.duration}ms`);
  root.style.setProperty('--keyboard-ease', timing.ease);
  nativeUntil = performance.now() + timing.duration + 60;
  lastEvent = 0;
  if (opening) {
    closing = false;
    if (!wasShown) {
      setHeight(root, fullHeight, 0, 0);
      root.dataset.keyboard = 'open';
      void root.offsetHeight;
    }
    root.dataset.keyboardMotion = 'open';
    startPin();
    setHeight(root, nativeKeyboardTarget(fullHeight, change.height), 0, Math.round(change.height));
  } else {
    closing = true;
    root.dataset.keyboardMotion = 'close';
    stopPin();
    setHeight(root, restingHeight(), 0, 0);
  }
  if (timing.duration > 0) schedule(timing.duration);
  else finish();
  if (opening !== open) {
    open = opening;
    for (const listener of listeners) listener();
  }
}

export function setKeyboardHint(duration: number, ease?: string) {
  hint = { duration, ease: ease ?? keyboardDefaultEase, at: Date.now() };
}

export function installKeyboardViewport() {
  const viewport = typeof window === 'undefined' ? undefined : window.visualViewport;
  if (installed || !viewport) return;
  installed = true;
  viewport.addEventListener('resize', apply);
  viewport.addEventListener('scroll', apply);
  window.addEventListener('orientationchange', apply);
  (window as unknown as { linkooKeyboardHint?: typeof setKeyboardHint }).linkooKeyboardHint =
    setKeyboardHint;
  (window as unknown as { linkooKeyboard?: typeof nativeKeyboard }).linkooKeyboard = nativeKeyboard;
  fullHeight = window.innerHeight || document.documentElement.clientHeight;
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
