import assert from 'node:assert/strict';
import test, { describe } from 'node:test';
import {
  initialLiveCall,
  nativeCallActions,
  type LiveCallState,
} from '../src/web/lib/live-call.ts';

const connecting: LiveCallState = { ...initialLiveCall, phase: 'connecting' };
const listening: LiveCallState = { ...initialLiveCall, phase: 'listening', sessionId: 's1' };

describe('nativeCallActions', () => {
  test('ignores invalid payloads and unknown phases', () => {
    assert.deepEqual(nativeCallActions(null, initialLiveCall), []);
    assert.deepEqual(nativeCallActions({ phase: 'x' }, initialLiveCall), []);
  });

  test('connecting starts only when idle', () => {
    assert.deepEqual(nativeCallActions({ phase: 'connecting' }, initialLiveCall), [
      { type: 'start' },
    ]);
    assert.deepEqual(nativeCallActions({ phase: 'connecting' }, connecting), []);
  });

  test('session maps to session action', () => {
    assert.deepEqual(nativeCallActions({ phase: 'session', sessionId: 's1' }, connecting), [
      { type: 'session', sessionId: 's1' },
    ]);
    assert.deepEqual(nativeCallActions({ phase: 'session' }, connecting), []);
  });

  test('connected fills in a missed start and session', () => {
    assert.deepEqual(
      nativeCallActions({ phase: 'connected', sessionId: 's1', startedAt: 1 }, initialLiveCall),
      [{ type: 'start' }, { type: 'session', sessionId: 's1' }, { type: 'connected' }],
    );
    assert.deepEqual(
      nativeCallActions(
        { phase: 'connected', sessionId: 's1' },
        { ...connecting, sessionId: 's1' },
      ),
      [{ type: 'connected' }],
    );
  });

  test('muted, ended and failed', () => {
    assert.deepEqual(nativeCallActions({ phase: 'muted', muted: true }, listening), [
      { type: 'mute', muted: true },
    ]);
    assert.deepEqual(nativeCallActions({ phase: 'muted' }, listening), []);
    assert.deepEqual(nativeCallActions({ phase: 'ended' }, listening), [{ type: 'hangup' }]);
    assert.deepEqual(nativeCallActions({ phase: 'ended' }, initialLiveCall), []);
    assert.deepEqual(nativeCallActions({ phase: 'failed', message: 'No' }, listening), [
      { type: 'fail', message: 'No' },
    ]);
  });
});
