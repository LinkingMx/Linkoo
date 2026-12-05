import assert from 'node:assert/strict';
import test, { describe } from 'node:test';
import { keyboardInset } from '../src/web/hooks/use-keyboard-viewport';

describe('keyboardInset', () => {
  test('reports a closed keyboard when viewports match', () => {
    assert.deepEqual(keyboardInset(800, 800), { inset: 0, open: false });
  });

  test('treats small differences such as browser chrome as closed', () => {
    assert.deepEqual(keyboardInset(800, 740), { inset: 60, open: false });
  });

  test('reports an open keyboard past the threshold', () => {
    assert.deepEqual(keyboardInset(800, 480), { inset: 320, open: true });
  });

  test('accounts for the visual viewport scroll offset', () => {
    assert.deepEqual(keyboardInset(800, 480, 100), { inset: 220, open: true });
  });

  test('never returns a negative inset', () => {
    assert.deepEqual(keyboardInset(800, 900), { inset: 0, open: false });
  });
});
