import assert from 'node:assert/strict';
import test, { describe } from 'node:test';
import type { Activity, Task, Turn } from '../src/shared/contracts.ts';
import {
  PILL_MAX_CHARS,
  clampPillLabel,
  deriveAvatarState,
  type AvatarInput,
} from '../src/web/lib/avatar-state.ts';

const turn = (status: Turn['status']): Turn => ({
  id: status,
  status,
  source: 'user',
  createdAt: new Date().toISOString(),
});

const activity = (extra: Partial<Activity> = {}): Activity => ({
  turnId: 't',
  taskId: null,
  title: null,
  step: null,
  site: null,
  since: '2026-01-01T00:00:00Z',
  doing: 'model',
  quietSince: '2026-01-01T00:00:00Z',
  ...extra,
});

const task = (status: Task['status']) => ({ id: 'k', status }) as Task;

const input = (extra: Partial<AvatarInput> = {}): AvatarInput => ({
  connected: true,
  activity: [],
  turns: [],
  tasks: [],
  streaming: false,
  pendingApproval: false,
  ...extra,
});

describe('deriveAvatarState', () => {
  test('idle when nothing is happening', () => {
    assert.deepEqual(deriveAvatarState(input()), { mood: 'idle' });
  });

  test('offline when disconnected beats everything', () => {
    const state = deriveAvatarState(
      input({ connected: false, turns: [turn('failed')], pendingApproval: true, streaming: true }),
    );
    assert.equal(state.mood, 'offline');
  });

  test('error when the newest turn failed', () => {
    assert.equal(deriveAvatarState(input({ turns: [turn('failed')] })).mood, 'error');
  });

  test('error beats waiting and working', () => {
    const state = deriveAvatarState(
      input({
        turns: [turn('failed')],
        pendingApproval: true,
        activity: [activity({ doing: 'tool', tool: 'x' })],
      }),
    );
    assert.equal(state.mood, 'error');
  });

  test('an old failure does not show as an error', () => {
    const old = { ...turn('failed'), createdAt: '2026-01-01T00:00:00Z' };
    assert.equal(deriveAvatarState(input({ turns: [old] })).mood, 'idle');
  });

  test('error clears once a newer turn exists', () => {
    assert.equal(
      deriveAvatarState(input({ turns: [turn('succeeded'), turn('failed')] })).mood,
      'idle',
    );
  });

  test('waiting when newest turn is waiting', () => {
    const state = deriveAvatarState(input({ turns: [turn('waiting')] }));
    assert.deepEqual(state, { mood: 'waiting', status: 'Waiting for you' });
  });

  test('waiting with approval says Needs your OK', () => {
    const state = deriveAvatarState(input({ pendingApproval: true }));
    assert.deepEqual(state, { mood: 'waiting', status: 'Needs your OK' });
  });

  test('waiting when a task needs the user', () => {
    const state = deriveAvatarState(input({ tasks: [task('working'), task('needs_you')] }));
    assert.equal(state.mood, 'waiting');
    assert.equal(state.status, 'Waiting for you');
  });

  test('waiting beats working and typing', () => {
    const state = deriveAvatarState(
      input({
        pendingApproval: true,
        streaming: true,
        activity: [activity({ doing: 'tool', tool: 'x' })],
      }),
    );
    assert.equal(state.mood, 'waiting');
  });

  test('working with tool name', () => {
    const state = deriveAvatarState(
      input({ activity: [activity({ doing: 'tool', tool: 'search' })] }),
    );
    assert.deepEqual(state, { mood: 'working', status: 'search' });
  });

  test('working prefers step, then site', () => {
    const step = activity({ doing: 'tool', tool: 'search', site: 'a.com', step: ' Reading page ' });
    assert.equal(deriveAvatarState(input({ activity: [step] })).status, 'Reading page');
    const site = activity({ doing: 'tool', tool: 'search', site: 'a.com' });
    assert.equal(deriveAvatarState(input({ activity: [site] })).status, 'Using a.com');
  });

  test('working beats typing', () => {
    const state = deriveAvatarState(
      input({ streaming: true, activity: [activity({ doing: 'tool', tool: 'x' })] }),
    );
    assert.equal(state.mood, 'working');
  });

  test('typing while streaming beats thinking', () => {
    const state = deriveAvatarState(input({ streaming: true, activity: [activity()] }));
    assert.equal(state.mood, 'typing');
  });

  test('thinking for model and queued activity', () => {
    for (const doing of ['model', 'queued'] as const) {
      const state = deriveAvatarState(input({ activity: [activity({ doing })] }));
      assert.deepEqual(state, { mood: 'thinking', status: 'Thinking' });
    }
  });

  test('background activity is ignored', () => {
    const state = deriveAvatarState(
      input({
        activity: [
          activity({ doing: 'tool', tool: 'x', background: true }),
          activity({ background: true }),
        ],
      }),
    );
    assert.equal(state.mood, 'idle');
  });
});

describe('clampPillLabel', () => {
  test('leaves short text unchanged', () => {
    assert.equal(clampPillLabel('Ready when you are'), 'Ready when you are');
    assert.equal(clampPillLabel('x'.repeat(22)), 'x'.repeat(22));
  });

  test('clamps long text to max with ellipsis', () => {
    const out = clampPillLabel('a'.repeat(60));
    assert.equal(out.length, PILL_MAX_CHARS);
    assert.ok(out.endsWith('…'));
  });

  test('trims on a word boundary when possible', () => {
    assert.equal(clampPillLabel('Using the calendar website now'), 'Using the calendar…');
    assert.equal(clampPillLabel('Searching flights today', 12), 'Searching…');
  });

  test('collapses whitespace and honors custom max', () => {
    assert.equal(clampPillLabel('  a   b  '), 'a b');
    assert.ok(clampPillLabel('one two three four five', 10).length <= 10);
  });
});
