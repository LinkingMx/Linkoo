import assert from 'node:assert/strict';
import test, { describe } from 'node:test';
import {
  isContinuous,
  keyboardDefaultDuration,
  keyboardDefaultEase,
  keyboardInset,
  keyboardTarget,
  keyboardTiming,
  nativeKeyboardTarget,
  pinnedToBottom,
} from '../src/web/hooks/use-keyboard-viewport';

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

describe('keyboardTiming', () => {
  test('falls back to defaults without a hint', () => {
    assert.deepEqual(keyboardTiming(null, 1000), {
      duration: keyboardDefaultDuration,
      ease: keyboardDefaultEase,
    });
  });

  test('uses a fresh native hint', () => {
    const hint = { duration: 250, ease: 'ease-out', at: 1000 };
    assert.deepEqual(keyboardTiming(hint, 1200), { duration: 250, ease: 'ease-out' });
  });

  test('ignores stale hints', () => {
    const hint = { duration: 250, ease: 'ease-out', at: 1000 };
    assert.equal(keyboardTiming(hint, 5000).duration, keyboardDefaultDuration);
  });

  test('clamps unreasonable durations', () => {
    assert.equal(keyboardTiming({ duration: 5000, ease: '', at: 0 }, 10).duration, 600);
    assert.equal(keyboardTiming({ duration: 10, ease: '', at: 0 }, 10).duration, 120);
  });

  test('is instant with reduced motion', () => {
    assert.equal(keyboardTiming(null, 0, true).duration, 0);
  });
});

describe('keyboardTarget', () => {
  test('follows the visual viewport while open', () => {
    assert.equal(keyboardTarget(true, 800, 480.4), 480);
  });

  test('returns to the layout height when closed', () => {
    assert.equal(keyboardTarget(false, 800, 480), 800);
  });
});

describe('pinnedToBottom', () => {
  test('detects a list scrolled to the end', () => {
    assert.equal(pinnedToBottom(2000, 1400, 600), true);
  });

  test('detects a list scrolled up', () => {
    assert.equal(pinnedToBottom(2000, 800, 600), false);
  });
});

describe('isContinuous', () => {
  test('treats rapid events as a continuous slide', () => {
    assert.equal(isContinuous(116, 100), true);
    assert.equal(isContinuous(300, 100), false);
  });
});

test('native keyboard target subtracts the keyboard overlap from the full height', () => {
  assert.equal(nativeKeyboardTarget(894, 415), 479);
  assert.equal(nativeKeyboardTarget(894, 0), 894);
  assert.equal(nativeKeyboardTarget(300, 415), 0);
});
