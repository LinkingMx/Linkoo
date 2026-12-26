import assert from 'node:assert/strict';
import test from 'node:test';
import { currentUserTime } from '../src/runtime/time-context.ts';
import { repair } from '../src/server/memory-lint.ts';
import { emptyTree, type Tree } from '../src/server/memory-tree.ts';
import { defaultPreferences, isQuietTime } from '../src/server/preferences.ts';
import { usageFileName } from '../src/server/usage-report.ts';
import { homeTimeZone, localDate } from '../src/shared/date-locale.ts';
import { memoryFileName } from '../src/shared/memory-export.ts';

const evenings = [
  ['2026-12-26T00:00:00Z', '2026-12-25', '18:00:00'],
  ['2026-12-26T05:59:59Z', '2026-12-25', '23:59:59'],
  ['2026-12-26T06:00:00Z', '2026-12-26', '00:00:00'],
  ['2027-01-01T00:30:00Z', '2026-12-31', '18:30:00'],
  ['2027-01-01T05:59:59Z', '2026-12-31', '23:59:59'],
  ['2027-01-01T06:00:00Z', '2027-01-01', '00:00:00'],
] as const;

test('today is the day in Mexico when the person has no saved time zone', () => {
  for (const [at, day, hour] of evenings) {
    const now = new Date(at);
    assert.equal(
      currentUserTime(undefined, now),
      `Current local time: ${day}T${hour}-06:00. User time zone: America/Mexico_City.`,
    );
    assert.equal(localDate(null, now), day);
    assert.equal(memoryFileName(now, null), `nod-memory-${day}.md`);
    assert.equal(usageFileName(now, homeTimeZone), `nod-usage-${day}.pdf`);
  }
});

test('a saved time zone wins over the one of Mexico', () => {
  const now = new Date('2027-01-01T06:30:00Z');
  assert.match(currentUserTime('America/Tijuana', now), /2026-12-31T22:30:00-08:00/);
  assert.equal(memoryFileName(now, 'America/Tijuana'), 'nod-memory-2026-12-31.md');
  assert.equal(memoryFileName(now, 'Europe/Madrid'), 'nod-memory-2027-01-01.md');
});

test('quiet hours without a saved time zone follow the clock of Mexico', () => {
  const night = { ...defaultPreferences, quietHoursEnabled: true, timeZone: null };
  const hours = { ...night, quietStart: '22:00', quietEnd: '07:00' };
  assert.equal(isQuietTime(hours, new Date('2027-01-01T00:30:00Z')), false);
  assert.equal(isQuietTime(hours, new Date('2027-01-01T04:30:00Z')), true);
});

test('a memory that lasts until today is kept until the day ends for the person', () => {
  const status = (at: string, timeZone: string | null) => {
    const tree: Tree = {
      ...emptyTree(),
      entries: [
        {
          area: 'routines',
          slug: 'office-hours',
          text: 'The office closes early.',
          origin: 'stated',
          expires: '2026-12-31',
          updated: '2026-12-01T00:00:00.000Z',
          sources: ['11111111-1111-4111-8111-111111111111'],
        },
      ],
    };
    repair(tree, new Date(at), timeZone);
    return tree.entries.length;
  };
  assert.equal(status('2027-01-01T03:30:00Z', null), 1);
  assert.equal(status('2027-01-01T06:30:00Z', null), 0);
  assert.equal(status('2027-01-01T06:30:00Z', 'America/Tijuana'), 1);
});
