import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { MessageRejectedError } from '../src/ports/agent.ts';
import { createWrittenSources } from '../src/server/written-sources.ts';

const left = '(link left out: it was not checked)';
const create = (options: { timeZone?: string; origin?: string; threadId?: string } = {}) =>
  createWrittenSources({ threadId: randomUUID(), ...options });

test('an answer keeps only the addresses that were read, given or configured', () => {
  const sources = create({ origin: 'https://nod.empresa.mx' });
  sources.learn(['Mi sitio es portal.empresa.mx', 'ana@correo.empresa.mx']);
  sources.read(
    'web_search',
    { query: 'https://inventada.mx/x' },
    'Nothing for https://inventada.mx/x. {"url":"https:\\/\\/www.sat.gob.mx\\/tramites\\/rfc?a=1&b=2"}',
  );
  for (const kept of [
    'https://nod.empresa.mx',
    'https://portal.empresa.mx/',
    'Ve [el trámite](https://sat.gob.mx/tramites/rfc?b=2&a=1&utm_source=x).',
    'https://www.sat.gob.mx/tramites y (https://www.sat.gob.mx/).',
    'Booking.com, sat.gob.mx, informe.final.md, v1.2.3, ana@otra.linking.mx y [Uso](/usage)',
    'https://example.com/a',
  ])
    assert.equal(sources.clean(kept), kept);
  assert.equal(sources.clean('Entra a [Linkoo](https://app.linking.mx/).'), 'Entra a Linkoo.');
  assert.equal(sources.clean('[https://app.linking.mx/](https://app.linking.mx/ "x")'), left);
  for (const invented of [
    'https://app.linking.mx/',
    'app.linking.mx',
    'www.linking.mx',
    'linking.mx/entrar',
    'https://inventada.mx/x',
    'https://correo.empresa.mx',
    'https://www.sat.gob.mx/otra',
    'https://www.sat.gob.mx/tramites/rfc?c=3',
    '<https://app.linking.mx/>',
  ])
    assert.equal(sources.clean(`Abre ${invented}, y listo.`), `Abre ${left}, y listo.`);
});

test('what the model wrote itself is not a reading, but an opened page is', () => {
  const sources = create();
  const url = 'https://app.linking.mx/';
  sources.read('delegate', {}, url);
  sources.read('write', { path: 'a.md', content: `Ver\n${url}` }, 'Saved.');
  sources.read('read', { path: 'a.md' }, url);
  assert.equal(sources.clean(url), left);
  sources.read('browser', { action: 'open', url }, `Opened ${url}`);
  assert.equal(sources.clean(url), url);
});

test('the same conversation remembers its readings and a picture may hold any address', () => {
  const threadId = randomUUID();
  create({ threadId }).learn('https://a.mx/b');
  assert.equal(create({ threadId }).clean('https://a.mx/b'), 'https://a.mx/b');
  assert.equal(create().clean('https://a.mx/b'), left);
  const sources = create();
  sources.picture();
  assert.equal(sources.clean('https://a.mx/b'), 'https://a.mx/b');
});

test('the model may correct an address once and a card loses only its unread links', () => {
  const sources = create();
  sources.learn('https://a.mx/b');
  const card = {
    version: 1 as const,
    type: 'items' as const,
    title: 'Opciones',
    sources: [
      { label: 'A', url: 'https://a.mx/b' },
      { label: 'B', url: 'https://nadie.com/b' },
    ],
    items: [{ title: 'Uno', sub: 'En https://nadie.com/b' }],
  };
  assert.throws(
    () => sources.review('Listo', card as never, { retry: true }),
    (error) => error instanceof MessageRejectedError && error.reason === 'unread_link',
  );
  const kept = sources.review('Listo', card as never, { retry: true });
  assert.equal(kept.text, 'Listo');
  const { sources: links, items } = kept.presentation as unknown as typeof card;
  assert.deepEqual(links, [{ label: 'A', url: 'https://a.mx/b' }]);
  assert.equal(items[0]!.sub, `En ${left}`);
});

test('a time keeps the zone its reading states', () => {
  const read = '{"consultado_en":"2026-01-10T04:10:00-06:00","otro":"2026-01-10T17:45:00Z"}';
  for (const timeZone of [undefined, 'America/Mexico_City']) {
    const sources = create({ timeZone });
    sources.learn(read);
    for (const [written, right] of [
      ['Consultado a las 04:10 UTC.', 'Consultado a las 04:10 UTC-6.'],
      ['4:10 a. m. (GMT)', '4:10 a. m. (UTC-6)'],
      ['**04:10** del 10 de enero, hora UTC', '**04:10** del 10 de enero, hora UTC-6'],
      ['10:10 UTC', '10:10 UTC'],
      ['04:10 UTC-6', '04:10 UTC-6'],
      ['17:45 UTC-6', '17:45 UTC'],
      ['5:45 p. m. UTC', '5:45 p. m. UTC'],
      ['09:33 UTC', '09:33 UTC'],
      ['04:10', '04:10'],
    ])
      assert.equal(sources.clean(written!), right);
    assert.equal(sources.clean('11:45 UTC'), timeZone ? '11:45 UTC-6' : '11:45 UTC');
    sources.learn('The call is at 04:10 UTC');
    assert.equal(sources.clean('04:10 UTC'), '04:10 UTC');
  }
});

test('the live text holds back an unread address and a wrong zone', () => {
  const sources = create();
  sources.learn('https://a.mx/b 2026-01-10T04:10:00-06:00');
  assert.ok(sources.previews('one', 'Ve https://a.'));
  assert.ok(sources.previews('one', 'mx/b y'));
  assert.ok(sources.previews('two', 'Ve https://'));
  assert.equal(sources.previews('two', 'app.linking'), false);
  assert.equal(sources.previews('three', 'A las 04:10 UTC'), false);
});
