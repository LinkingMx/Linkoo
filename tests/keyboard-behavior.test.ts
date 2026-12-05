import assert from 'node:assert/strict';
import test from 'node:test';
import {
  composerFocused,
  dismissesKeyboard,
  interactiveTarget,
  movedBeyond,
} from '../src/web/lib/keyboard-behavior.ts';

function target(matches: boolean) {
  return { closest: () => (matches ? {} : null) } as unknown as EventTarget;
}

test('movement threshold', () => {
  assert.equal(movedBeyond({ x: 0, y: 0 }, { x: 3, y: 4 }), false);
  assert.equal(movedBeyond({ x: 0, y: 0 }, { x: 0, y: 11 }), true);
  assert.equal(movedBeyond({ x: 5, y: 5 }, { x: -6, y: 5 }), true);
});

test('interactive targets', () => {
  assert.equal(interactiveTarget(target(true)), true);
  assert.equal(interactiveTarget(target(false)), false);
  assert.equal(interactiveTarget(null), false);
});

test('tap or drag decision', () => {
  const origin = { x: 10, y: 10 };
  assert.equal(dismissesKeyboard(origin, origin, target(false)), true);
  assert.equal(dismissesKeyboard(origin, origin, target(true)), false);
  assert.equal(dismissesKeyboard(origin, { x: 10, y: 40 }, target(true)), true);
});

test('composer focus', () => {
  assert.equal(composerFocused(null), false);
  assert.equal(composerFocused({ closest: () => ({}) } as unknown as Element), true);
  assert.equal(composerFocused({ closest: () => null } as unknown as Element), false);
});
