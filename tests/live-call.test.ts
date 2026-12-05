import assert from 'node:assert/strict';
import test, { describe } from 'node:test';
import {
  TRANSCRIPT_LINES,
  callAvatar,
  initialLiveCall,
  liveCallReducer,
  parseVoiceLiveMessage,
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
    assert.deepEqual(callAvatar(state), { mood: 'waiting', status: 'Necesita tu OK' });
  });

  test('keeps only the latest transcript lines and ignores events after the call ended', () => {
    let state = connected();
    for (let index = 0; index < TRANSCRIPT_LINES + 3; index++)
      state = liveCallReducer(state, {
        type: 'event',
        event: { sessionId: 's1', kind: 'transcript', role: 'user', text: `line ${index}` },
      });
    assert.equal(state.transcript.length, TRANSCRIPT_LINES);
    assert.equal(state.transcript.at(-1)?.text, `line ${TRANSCRIPT_LINES + 2}`);
    state = liveCallReducer(state, { type: 'hangup' });
    state = liveCallReducer(state, {
      type: 'event',
      event: { sessionId: 's1', kind: 'state', state: 'speaking' },
    });
    assert.equal(state.phase, 'closed');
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
