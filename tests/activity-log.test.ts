import assert from 'node:assert/strict';
import test, { describe } from 'node:test';
import {
  appendLine,
  clockLabel,
  lineFor,
  LOG_MAX,
  pickWord,
  replaceLast,
} from '../src/web/lib/activity-log.ts';

const line = (tag: string, text: string) => ({ tag, text, at: 0 });
const words = ['a', 'b', 'c'];

describe('activity log helpers', () => {
  test('appends and dedupes against the previous line', () => {
    const one = appendLine([], line('→', 'Search'));
    assert.equal(appendLine(one, line('→', 'Search')).length, 1);
    assert.equal(appendLine(one, line('→', 'Read')).length, 2);
    assert.equal(appendLine(appendLine(one, line('ok', 'Done')), line('→', 'Search')).length, 3);
  });

  test('caps the number of lines', () => {
    let lines = [] as ReturnType<typeof line>[];
    for (let index = 0; index < LOG_MAX + 4; index++)
      lines = appendLine(lines, line('→', `${index}`));
    assert.equal(lines.length, LOG_MAX);
    assert.equal(lines[lines.length - 1]!.text, `${LOG_MAX + 3}`);
  });

  test('replaces the last line in place', () => {
    const lines = replaceLast([line('ok', 'Done'), line('··', 'a')], line('··', 'b'));
    assert.deepEqual(
      lines.map((entry) => entry.text),
      ['Done', 'b'],
    );
  });

  test('picks words deterministically and rotates', () => {
    assert.equal(pickWord(words, 'turn-1'), pickWord(words, 'turn-1'));
    assert.notEqual(pickWord(words, 'turn-1', 0), pickWord(words, 'turn-1', 1));
  });

  test('maps moods to tagged lines', () => {
    assert.deepEqual(lineFor('working', 'Using Sentry', 'w', 1), {
      tag: '→',
      text: 'Using Sentry',
      at: 1,
    });
    assert.equal(lineFor('typing', undefined, 'w')?.tag, '✎');
    assert.equal(lineFor('error', undefined, 'w')?.tag, '!!');
    assert.equal(lineFor('idle', undefined, 'w'), null);
    assert.equal(clockLabel(undefined), '--:--');
  });
});
