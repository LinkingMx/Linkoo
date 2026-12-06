import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path: string) => readFileSync(path, 'utf8');

test('linking.css is the last stylesheet imported by the web entry', () => {
  const imports = [...read('src/web/main.tsx').matchAll(/^import\s+'([^']+\.css)';$/gm)];
  assert.equal(imports.at(-1)?.[1], './linking.css');
  const source = read('src/web/main.tsx');
  assert.ok(source.indexOf("'./theme.css'") < source.indexOf("'./linking.css'"));
});

test('index.html loads the locale before the theme and the app', () => {
  const html = read('index.html');
  const locale = html.indexOf('<script src="/locale.js"></script>');
  const theme = html.indexOf('<script src="/theme-init.js"></script>');
  const app = html.search(/<script[^>]+type="module"/);
  assert.ok(locale >= 0 && theme > locale);
  assert.ok(app < 0 || app > theme);
});

test('the server publishes NOD_LOCALE as /locale.js', () => {
  const server = read('src/server/index.ts');
  assert.match(server, /app\.get\('\/locale\.js'/);
  assert.match(server, /process\.env\.NOD_LOCALE/);
});

test('theme.css keeps the Linking palette', () => {
  const theme = read('src/web/theme.css');
  for (const token of [
    '--white: #faf3f3',
    '--ink: #31263b',
    '--brand-pink: #f5c0c0',
    '--pink-70: #9e4a55',
    '--radius-full: 0px',
  ])
    assert.ok(theme.includes(token), token);
});

test('desktop keeps the Linkoo identity', () => {
  assert.equal(JSON.parse(read('desktop/package.json')).productName, 'Linkoo');
  assert.match(read('desktop/scripts/build-app.mjs'), /appBundleId: 'mx\.linking\.linkoo'/);
});

test('NOTICE keeps crediting Nod and n8n', () => {
  assert.match(read('NOTICE'), /^Nod\nCopyright \d{4} n8n GmbH/);
});
