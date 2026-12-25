import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createNativeActionBridge,
  decodeAttachments,
  parseNativeAction,
} from '../src/web/lib/native-actions.ts';
import { photoFits, photoName, photoSize, photoType } from '../src/web/lib/photo.ts';
import { modelImageBytes } from '../src/shared/model-images.ts';

const hello = Buffer.from('hello').toString('base64');

test('parseNativeAction accepts only known actions', () => {
  assert.equal(parseNativeAction({ action: 'ask' }), 'ask');
  assert.equal(parseNativeAction({ action: 'voice' }), 'voice');
  assert.equal(parseNativeAction({ action: 'call' }), 'call');
  assert.equal(parseNativeAction({ action: 'nope' }), null);
  assert.equal(parseNativeAction(null), null);
  assert.equal(parseNativeAction('ask'), null);
});

const none = { overCount: 0, overSize: 0, unreadable: 0 };

test('decodeAttachments keeps readable files and counts the rest', async () => {
  const good = { name: 'a.jpg', type: 'image/jpeg', data: hello };
  const result = decodeAttachments({
    files: [
      good,
      null,
      { name: 'a', type: 'x' },
      { name: '', data: hello },
      { name: 'a', data: '***' },
      { name: 'b.bin', type: 'x/y', data: hello },
    ],
  });
  assert.deepEqual(
    result?.files.map(({ name, type }) => [name, type]),
    [
      ['a.jpg', 'image/jpeg'],
      ['b.bin', 'x/y'],
    ],
  );
  assert.equal(await result?.files[0]?.text(), 'hello');
  assert.deepEqual(result?.rejected, { ...none, unreadable: 4 });
  assert.deepEqual(decodeAttachments({ files: [{ name: 'a' }] }), {
    files: [],
    rejected: { ...none, unreadable: 1 },
  });
  assert.equal(decodeAttachments({ files: [] }), null);
  assert.equal(decodeAttachments(null), null);
});

test('decodeAttachments keeps what fits the count and total size', () => {
  const item = { name: 'a', type: 'image/jpeg', data: hello };
  const many = decodeAttachments({ files: Array(12).fill(item) });
  assert.equal(many?.files.length, 10);
  assert.deepEqual(many?.rejected, { ...none, overCount: 2 });
  const big = 'A'.repeat(Math.ceil((91 * 1024 * 1024 * 4) / 3 / 4) * 4);
  const mixed = decodeAttachments({ files: [item, { ...item, data: big }, item] });
  assert.equal(mixed?.files.length, 2);
  assert.deepEqual(mixed?.rejected, { ...none, overSize: 1 });
});

test('photos are recognized by type or extension and other files are left alone', () => {
  assert.equal(photoType('image/heic', 'IMG_1.HEIC'), 'image/heic');
  assert.equal(photoType('', 'IMG_1.HEIC'), 'image/heic');
  assert.equal(photoType('application/octet-stream', 'IMG_1.JPG'), 'image/jpeg');
  assert.equal(photoType('image/jpg', 'a'), 'image/jpeg');
  for (const [type, name] of [
    ['image/gif', 'a.gif'],
    ['image/svg+xml', 'a.svg'],
    ['', 'a.gif'],
    ['', 'constructor'],
    ['application/pdf', 'a.jpg'],
  ])
    assert.equal(photoType(type!, name!), null);
});

test('only photos the model already accepts skip conversion', () => {
  const photo = { type: 'image/jpeg', size: modelImageBytes, width: 2048, height: 1536 };
  assert.equal(photoFits(photo), true);
  assert.equal(photoFits({ ...photo, type: 'image/heic' }), false);
  assert.equal(photoFits({ ...photo, size: modelImageBytes + 1 }), false);
  assert.equal(photoFits({ ...photo, height: 2049 }), false);
  assert.deepEqual(photoSize(4032, 3024), { width: 2048, height: 1536 });
  assert.deepEqual(photoSize(3024, 4032), { width: 1536, height: 2048 });
  assert.deepEqual(photoSize(800, 600), { width: 800, height: 600 });
  assert.deepEqual(photoSize(9000, 1), { width: 2048, height: 1 });
  assert.equal(photoName('IMG_1.HEIC'), 'IMG_1.jpg');
  assert.equal(photoName('viaje 12.06'), 'viaje 12.06.jpg');
  assert.equal(photoName('.png'), 'photo.jpg');
});

test('bridge buffers the latest action until a subscriber exists', () => {
  const bridge = createNativeActionBridge();
  bridge.action({ action: 'voice' });
  bridge.action({ action: 'call' });
  bridge.attach({ files: [new File([], 'a.jpg')], rejected: { ...none, unreadable: 1 } });
  bridge.attach({ files: [new File([], 'b.jpg')], rejected: { ...none, overCount: 2 } });
  const actions: string[] = [];
  const attached: unknown[] = [];
  const stop = bridge.subscribe({
    action: (action) => actions.push(action),
    attach: ({ files, rejected }) =>
      attached.push(
        files.map((file) => file.name),
        rejected,
      ),
  });
  assert.deepEqual(actions, ['call']);
  assert.deepEqual(attached, [['a.jpg', 'b.jpg'], { overCount: 2, overSize: 0, unreadable: 1 }]);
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
