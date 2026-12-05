import assert from 'node:assert/strict';
import test, { describe } from 'node:test';
import {
  CALL_BARS,
  audioLevel,
  barHeights,
  callBarMode,
  callBarVisible,
  formatCallTimer,
  initialLiveCall,
  liveCallReducer,
  parseVoiceLiveMessage,
  pushLevel,
  type LiveCallState,
} from '../src/web/lib/live-call.ts';

const connected = (): LiveCallState => {
  let state = liveCallReducer(initialLiveCall, { type: 'start' });
  state = liveCallReducer(state, { type: 'session', sessionId: 's1' });
  return liveCallReducer(state, { type: 'connected' });
};

describe('live call state', () => {
  test('follows server state events for its own session only', () => {
    let state = connected();
    assert.equal(state.phase, 'listening');
    state = liveCallReducer(state, {
      type: 'event',
      event: { sessionId: 'other', kind: 'state', state: 'speaking' },
    });
    assert.equal(state.phase, 'listening');
    state = liveCallReducer(state, {
      type: 'event',
      event: { sessionId: 's1', kind: 'state', state: 'waiting_approval' },
    });
    assert.equal(state.phase, 'waiting_approval');
    assert.equal(callBarMode(state), 'approval');
  });

  test('ignores events after the call ended and stays on the bar until dismissed', () => {
    let state = liveCallReducer(connected(), { type: 'hangup' });
    state = liveCallReducer(state, {
      type: 'event',
      event: { sessionId: 's1', kind: 'state', state: 'speaking' },
    });
    assert.equal(state.phase, 'closed');
    assert.equal(callBarVisible(state.phase), false);
    assert.equal(callBarVisible('error'), true);
    assert.equal(callBarVisible('working'), true);
  });

  test('a server error ends the call with its message', () => {
    const state = liveCallReducer(connected(), {
      type: 'event',
      event: { sessionId: 's1', kind: 'error', message: 'boom' },
    });
    assert.equal(state.phase, 'error');
    assert.equal(state.error, 'boom');
  });
});

describe('voiceLive SSE parsing', () => {
  test('accepts well-formed events and rejects malformed ones', () => {
    assert.deepEqual(
      parseVoiceLiveMessage({
        type: 'voiceLive',
        event: { sessionId: 's', kind: 'state', state: 'speaking' },
      }),
      { sessionId: 's', kind: 'state', state: 'speaking' },
    );
    assert.equal(
      parseVoiceLiveMessage({
        type: 'voiceLive',
        event: { sessionId: 's', kind: 'state', state: 'bogus' },
      }),
      null,
    );
    assert.equal(parseVoiceLiveMessage({ type: 'delta' }), null);
    assert.equal(
      parseVoiceLiveMessage({
        type: 'voiceLive',
        event: { kind: 'transcript', role: 'user', text: 'x' },
      }),
      null,
    );
  });
});

describe('call bar helpers', () => {
  test('maps phase and mute to a bar mode', () => {
    assert.equal(callBarMode({ phase: 'connecting', muted: false }), 'connecting');
    assert.equal(callBarMode({ phase: 'working', muted: false }), 'working');
    assert.equal(callBarMode({ phase: 'speaking', muted: false }), 'live');
    assert.equal(callBarMode({ phase: 'listening', muted: true }), 'muted');
    assert.equal(callBarMode({ phase: 'error', muted: false }), 'error');
  });

  test('formats the elapsed timer as m:ss', () => {
    assert.equal(formatCallTimer(-5), '0:00');
    assert.equal(formatCallTimer(2400), '0:02');
    assert.equal(formatCallTimer(61_000), '1:01');
    assert.equal(formatCallTimer(600_000), '10:00');
  });

  test('turns audio samples into a level and recent levels into bar heights', () => {
    assert.equal(audioLevel(new Uint8Array(64).fill(128)), 0);
    assert.equal(audioLevel(new Uint8Array(0)), 0);
    assert.equal(audioLevel(new Uint8Array(64).fill(255)), 1);
    let levels: number[] = [];
    for (let index = 0; index < CALL_BARS + 10; index++) levels = pushLevel(levels, 0.5);
    assert.equal(levels.length, CALL_BARS);
    levels = pushLevel(levels, 5);
    assert.equal(levels.at(-1), 1);
    const heights = barHeights([0.01, 0.4]);
    assert.equal(heights.length, CALL_BARS);
    assert.deepEqual(heights.slice(-2), [0, 0.4]);
    assert.equal(heights[0], 0);
  });
});
