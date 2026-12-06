import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import { haptic, isNativeApp } from '../src/web/lib/native-app.ts';

const scope = globalThis as Record<string, unknown>;
const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

afterEach(() => {
  delete scope.webkit;
  if (original) Object.defineProperty(globalThis, 'navigator', original);
  else delete scope.navigator;
});

function userAgent(value: string) {
  Object.defineProperty(globalThis, 'navigator', {
    value: { userAgent: value },
    configurable: true,
  });
}

test('isNativeApp detects the user agent token', () => {
  userAgent('Mozilla/5.0 (iPhone) Mobile/15E148 LinkooApp/1');
  assert.equal(isNativeApp(), true);
  userAgent('Mozilla/5.0 (iPhone) Safari');
  assert.equal(isNativeApp(), false);
});

test('isNativeApp is safe without navigator', () => {
  Object.defineProperty(globalThis, 'navigator', { value: undefined, configurable: true });
  assert.equal(isNativeApp(), false);
});

test('haptic is a silent no-op without the handler', () => {
  assert.doesNotThrow(() => haptic('light'));
  scope.webkit = { messageHandlers: {} };
  assert.doesNotThrow(() => haptic('light'));
});

test('haptic posts to the native handler', () => {
  const sent: unknown[] = [];
  scope.webkit = { messageHandlers: { linkoo: { postMessage: (m: unknown) => sent.push(m) } } };
  haptic('success');
  assert.deepEqual(sent, [{ type: 'haptic', style: 'success' }]);
});

test('haptic never throws when the handler fails', () => {
  scope.webkit = {
    messageHandlers: {
      linkoo: {
        postMessage: () => {
          throw new Error('boom');
        },
      },
    },
  };
  assert.doesNotThrow(() => haptic('error'));
});
