import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceReveal,
  initialReveal,
  isNewMessage,
  revealRate,
  snapToWord,
} from '../src/web/lib/smooth-replies.ts';

test('reveal rate has a floor and speeds up with backlog', () => {
  assert.equal(revealRate(2, false), 40);
  assert.ok(revealRate(900, false) > revealRate(100, false));
  assert.ok(revealRate(300, true) > revealRate(300, false));
});

test('snapToWord extends to the next whitespace within a short lookahead', () => {
  assert.equal(snapToWord('hello world again', 3), 5);
  assert.equal(snapToWord('abcdefghijklmnopqrstuvwxyz', 3), 3);
  assert.equal(snapToWord('abc', 10), 3);
});

test('advanceReveal always progresses and never overshoots', () => {
  const text = 'word '.repeat(200);
  let shown = initialReveal(text);
  assert.ok(shown > 0 && shown <= 20);
  let frames = 0;
  while (shown < text.length && frames < 1000) {
    const next = advanceReveal(text, shown, 45, false);
    assert.ok(next > shown && next <= text.length);
    shown = next;
    frames++;
  }
  assert.equal(shown, text.length);
});

test('a finished stream catches up within about a second', () => {
  const text = 'sentence one. '.repeat(40);
  let shown = 0;
  let elapsed = 0;
  while (shown < text.length && elapsed < 5000) {
    shown = advanceReveal(text, shown, 45, true);
    elapsed += 45;
  }
  assert.equal(shown, text.length);
  assert.ok(elapsed <= 1000, `took ${elapsed}ms`);
});

test('advanceReveal returns the full length when nothing is pending', () => {
  assert.equal(advanceReveal('abc', 3, 45, false), 3);
  assert.equal(advanceReveal('abc', 9, 45, false), 3);
  assert.equal(initialReveal(''), 0);
});

test('only messages newer than the loaded history count as new', () => {
  const since = Date.parse('2026-01-01T00:00:00Z');
  assert.equal(
    isNewMessage({ since, createdAt: '2025-12-31T00:00:00Z', optimistic: false }),
    false,
  );
  assert.equal(isNewMessage({ since, createdAt: '2026-01-02T00:00:00Z', optimistic: false }), true);
  assert.equal(
    isNewMessage({ since: null, createdAt: '2026-01-02T00:00:00Z', optimistic: false }),
    false,
  );
  assert.equal(isNewMessage({ since: null, createdAt: 'x', optimistic: true }), true);
  assert.equal(isNewMessage({ since, createdAt: 'bad', optimistic: false }), false);
});
