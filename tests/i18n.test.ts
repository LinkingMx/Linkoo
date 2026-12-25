import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { contextKey, locale, setLocale, t, tc, tn } from '../src/shared/i18n.ts';
import { translationKeys } from '../src/shared/i18n-keys.ts';
import { esMX } from '../src/shared/locales/es-MX/index.ts';

async function sources(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(
    entries.map((entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return entry.name === 'locales' ? [] : sources(path);
      return /\.tsx?$/.test(entry.name) ? [path] : [];
    }),
  );
  return files.flat();
}

test('translates with placeholders, context and plurals', () => {
  const before = locale();
  try {
    setLocale('en');
    assert.equal(t('Hello {name}', { name: 'Ana' }), 'Hello Ana');
    assert.equal(tn('{count} file', '{count} files', 2), '2 files');
    assert.equal(tc('account', 'Connected'), 'Connected');
    setLocale('xx');
    assert.equal(t('Untranslated'), 'Untranslated');
    assert.equal(contextKey('Start', 'telegram'), 'telegram\u0004Start');
  } finally {
    setLocale(before);
  }
});

test('extracts literal translation keys', () => {
  const keys = translationKeys(
    `t('Send'); tc('account', "Connected"); tn('{count} file', '{count} files', n); at('x'); t(\`Done\`)`,
  );
  assert.deepEqual(
    [...keys].sort(),
    ['Done', 'Send', '{count} file', '{count} files', contextKey('Connected', 'account')].sort(),
  );
});

test('every wrapped string has a Latin-American Spanish translation', async () => {
  const missing = new Set<string>();
  for (const file of [...(await sources('src')), ...(await sources('desktop/ui'))])
    for (const key of translationKeys(await readFile(file, 'utf8')))
      if (!(key in esMX)) missing.add(key);
  assert.deepEqual([...missing].sort(), []);
});
