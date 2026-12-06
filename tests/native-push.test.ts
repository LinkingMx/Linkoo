import assert from 'node:assert/strict';
import test from 'node:test';
import { parsePushResult, parsePushTarget, readPushDevice } from '../src/web/lib/native-push.ts';

const token = 'ab'.repeat(32);

test('parsePushResult accepts granted results with a hex token', () => {
  assert.deepEqual(parsePushResult({ permission: 'granted', token, environment: 'sandbox' }), {
    permission: 'granted',
    token,
    environment: 'sandbox',
  });
});

test('parsePushResult drops invalid tokens and environments', () => {
  assert.deepEqual(parsePushResult({ permission: 'granted', token: 'xyz', environment: 'dev' }), {
    permission: 'granted',
  });
  assert.deepEqual(parsePushResult({ permission: 'denied' }), { permission: 'denied' });
});

test('parsePushResult rejects unknown shapes', () => {
  assert.equal(parsePushResult(null), null);
  assert.equal(parsePushResult('granted'), null);
  assert.equal(parsePushResult({ permission: 'maybe' }), null);
});

test('parsePushTarget needs both ids', () => {
  assert.deepEqual(parsePushTarget({ threadId: 't', messageId: 'm' }), {
    threadId: 't',
    messageId: 'm',
  });
  assert.equal(parsePushTarget({ threadId: 't' }), null);
  assert.equal(parsePushTarget({ threadId: '', messageId: 'm' }), null);
  assert.equal(parsePushTarget(undefined), null);
});

test('readPushDevice reads stored devices and tolerates bad storage', () => {
  const scope = globalThis as Record<string, unknown>;
  const values = new Map<string, string>();
  scope.localStorage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  };
  assert.equal(readPushDevice('u1'), null);
  values.set('nod.push.device.u1', JSON.stringify({ id: 'd1', token, environment: 'sandbox' }));
  assert.equal(readPushDevice('u1')?.id, 'd1');
  values.set('nod.push.device.u1', '{bad');
  assert.equal(readPushDevice('u1'), null);
  delete scope.localStorage;
});
