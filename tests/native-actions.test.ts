import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createNativeActionBridge,
  decodeAttachments,
  parseNativeAction,
} from '../src/web/lib/native-actions.ts';

const hello = Buffer.from('hello').toString('base64');

test('parseNativeAction accepts only known actions', () => {
  assert.equal(parseNativeAction({ action: 'ask' }), 'ask');
  assert.equal(parseNativeAction({ action: 'voice' }), 'voice');
  assert.equal(parseNativeAction({ action: 'call' }), 'call');
  assert.equal(parseNativeAction({ action: 'nope' }), null);
  assert.equal(parseNativeAction(null), null);
  assert.equal(parseNativeAction('ask'), null);
});

test('decodeAttachments builds files and validates input', async () => {
  const files = decodeAttachments({
    files: [{ name: 'a.jpg', type: 'image/jpeg', data: hello }],
  });
  assert.equal(files?.length, 1);
  assert.equal(files?.[0]?.name, 'a.jpg');
  assert.equal(files?.[0]?.type, 'image/jpeg');
  assert.equal(await files?.[0]?.text(), 'hello');
  assert.equal(decodeAttachments({ files: [] }), null);
  assert.equal(decodeAttachments({ files: [{ name: 'a', type: 'x' }] }), null);
  assert.equal(decodeAttachments({ files: [{ name: 'a', type: 'x', data: '***' }] }), null);
  assert.equal(decodeAttachments(null), null);
  const unknown = decodeAttachments({ files: [{ name: 'a.bin', type: 'x/y', data: hello }] });
  assert.equal(unknown?.[0]?.type, 'x/y');
});

test('decodeAttachments rejects too many files or too many bytes', () => {
  const item = { name: 'a', type: 'image/jpeg', data: hello };
  assert.equal(decodeAttachments({ files: Array(11).fill(item) }), null);
  assert.equal(decodeAttachments({ files: Array(10).fill(item) })?.length, 10);
  const big = 'A'.repeat(Math.ceil((91 * 1024 * 1024 * 4) / 3 / 4) * 4);
  assert.equal(decodeAttachments({ files: [{ name: 'big', type: 'x', data: big }] }), null);
});

test('bridge buffers the latest action until a subscriber exists', () => {
  const bridge = createNativeActionBridge();
  bridge.action({ action: 'voice' });
  bridge.action({ action: 'call' });
  bridge.attach({ files: [{ name: 'a.jpg', type: 'image/jpeg', data: hello }] });
  const actions: string[] = [];
  const attached: string[] = [];
  const stop = bridge.subscribe({
    action: (action) => actions.push(action),
    attach: (files) => attached.push(...files.map((file) => file.name)),
  });
  assert.deepEqual(actions, ['call']);
  assert.deepEqual(attached, ['a.jpg']);
  bridge.action({ action: 'ask' });
  bridge.action({ action: 'bad' });
  assert.deepEqual(actions, ['call', 'ask']);
  stop();
  bridge.action({ action: 'voice' });
  assert.deepEqual(actions, ['call', 'ask']);
  const again: string[] = [];
  bridge.subscribe({ action: (action) => again.push(action) });
  assert.deepEqual(again, ['voice']);
});
