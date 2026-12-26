import assert from 'node:assert/strict';
import test from 'node:test';
import type { AgentEvent, ModelUsageObservation } from '../src/ports/agent.ts';
import { turnSteps } from '../src/runtime/turn-steps.ts';

const usage = (model: string, input: number, output: number): ModelUsageObservation => ({
  type: 'model_usage',
  id: 'fixture',
  provider: 'fixture',
  model,
  inputTokens: input,
  outputTokens: output,
  cacheReadTokens: 100,
  cacheWriteTokens: 0,
  totalTokens: input + output + 100,
  costUsd: null,
  costSource: 'unavailable',
  createdAt: '2026-12-25T12:00:00Z',
});

function clock() {
  let at = 1_000;
  return { now: () => at, pass: (ms: number) => (at += ms) };
}

test('every step of a turn keeps its time and nothing of what was said', async () => {
  const { now, pass } = clock();
  const timing = turnSteps(now);
  const model = timing.model();
  const say = (...events: AgentEvent[]) => events.forEach(model.event);
  pass(300);
  timing.prepared();
  say({ type: 'turn_start' });
  pass(2_000);
  say({ type: 'message_start' }, { type: 'text_delta', text: 'Secret balance $815.00' });
  pass(500);
  // A tool call after some text splits the message; the request is still the same one.
  say({ type: 'message_end', beforeTool: 'codemode' }, { type: 'message_start' });
  pass(500);
  say(usage('model-a', 40, 7), { type: 'message_end', status: 'succeeded' });
  pass(1_500);
  timing.tool('mcp__core__bancos_saldo', 1_200, 'succeeded', { nested: true });
  timing.tool('codemode', 1_500, 'succeeded');
  say({ type: 'turn_start' });
  pass(4_000);
  say(
    { type: 'message_start' },
    usage('model-a', 60, 20),
    { type: 'final', text: 'The secret balance is $518.00' },
    { type: 'message_end', status: 'succeeded' },
  );
  await assert.rejects(
    timing.reply(
      async () => {
        pass(20);
        throw new Error('The secret balance');
      },
      () => 'unread_figure',
    ),
  );
  timing.correcting(true);
  say({ type: 'turn_start' });
  pass(5_000);
  model.cut();
  timing.correcting(false);
  const record = timing.finish('succeeded');
  assert.deepEqual(record, {
    status: 'succeeded',
    ms: 13_820,
    corrections: 1,
    steps: [
      { step: 'prepare', at: 0, ms: 300 },
      {
        step: 'model',
        name: 'fixture/model-a',
        inputTokens: 140,
        outputTokens: 7,
        firstMs: 2_000,
        status: 'succeeded',
        at: 300,
        ms: 3_000,
      },
      {
        step: 'tool',
        name: 'mcp__core__bancos_saldo',
        status: 'succeeded',
        nested: true,
        at: 3_600,
        ms: 1_200,
      },
      { step: 'tool', name: 'codemode', status: 'succeeded', at: 3_300, ms: 1_500 },
      {
        step: 'model',
        name: 'fixture/model-a',
        inputTokens: 160,
        outputTokens: 20,
        firstMs: 4_000,
        status: 'succeeded',
        at: 4_800,
        ms: 4_000,
      },
      { step: 'reply', status: 'unread_figure', at: 8_800, ms: 20 },
      { step: 'model', status: 'cancelled', correction: true, at: 8_820, ms: 5_000 },
    ],
  });
  assert.doesNotMatch(JSON.stringify(record), /secret|815|518/i);
});

test('a subagent is told apart, and a long turn says how many steps it left out', () => {
  const { now, pass } = clock();
  const timing = turnSteps(now);
  const child = timing.model(true);
  child.event({ type: 'turn_start' });
  pass(900);
  child.event({ type: 'message_end', status: 'failed' });
  child.cut();
  for (let call = 0; call < 205; call++) timing.tool('read a file\nnow', 1, 'succeeded');
  const { steps, omitted } = timing.finish('failed');
  assert.deepEqual(steps[0], { step: 'model', status: 'failed', child: true, at: 0, ms: 900 });
  assert.equal(steps[1]!.name, 'read_a_file_now');
  assert.equal(steps.length, 200);
  assert.equal(omitted, 6);
});
