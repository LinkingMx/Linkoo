import assert from 'node:assert/strict';
import test from 'node:test';
import { MessageRejectedError } from '../src/ports/agent.ts';
import { createReceiptCounts } from '../src/server/receipt-counts.ts';
import { locale, setLocale } from '../src/shared/i18n.ts';
import type { Presentation } from '../src/shared/presentation.ts';

/** November 2026 of the laboratory company, as in the records of December 25, 2026. */
const row = (serie_folio: string, tipo = 'ingreso', extra: Record<string, unknown> = {}) => ({
  id: `id-${serie_folio}`,
  direccion: 'emitidos',
  tipo,
  serie_folio,
  moneda: 'MXN',
  importe: '1000.00',
  estado: 'vigente',
  tercero: 'Cliente de laboratorio',
  metodo_de_pago: 'PPD',
  estado_de_pago: tipo === 'ingreso' ? 'pendiente' : null,
  ...extra,
});
const november = [
  ...['LAB-1', 'LAB-2', 'LAB-3', 'LAB-4', 'LAB-5', 'LAB-6', 'LAB-9', 'LAB-10'].map((folio) =>
    row(folio),
  ),
  row('LAB-7', 'ingreso', { moneda: 'USD' }),
  row('LAB-8', 'ingreso', { estado: 'cancelado', importe: '99999.99' }),
  row('NC-5', 'egreso'),
  row('NC-6', 'egreso'),
  row('NC-7', 'egreso'),
  row('CP-1', 'pago', { moneda: null, importe: null }),
];
const sum = (extra: Record<string, unknown> = {}) => ({
  direccion: 'emitidos',
  moneda: 'MXN',
  quien_cobra: 'La empresa les cobra a sus clientes',
  importe: '110040.50',
  conteo: 8,
  importe_de_notas_de_credito: '10500.25',
  conteo_de_notas_de_credito: 3,
  importe_menos_notas_de_credito: '99540.25',
  ...extra,
});
const sums = [
  sum(),
  sum({ moneda: 'USD', importe: '1000.00', conteo: 1, conteo_de_notas_de_credito: 0 }),
];
const lookup = (
  comprobantes: unknown[] | undefined = november,
  datos: Record<string, unknown> = {},
  periodo = { desde: '2026-11-01', hasta: '2026-11-30' },
) =>
  `Comprobantes.\n${JSON.stringify({
    solicitud_id: '019b0000-0000-7000-8000-000000000001',
    estado: 'ok',
    alcance: {
      razon_social: { id: 'empresa-a', nombre: 'Empresa A de laboratorio' },
      periodo,
      detalle: 'renglon',
    },
    datos: {
      conteo: november.length,
      sumas_de_ingreso_vigentes: sums,
      ...datos,
      ...(comprobantes ? { comprobantes } : {}),
    },
  })}`;
const create = (question: string, ...readings: string[]) => {
  const counts = createReceiptCounts();
  counts.hear(question);
  for (const reading of readings) counts.read('codemode', reading);
  return counts;
};
const question =
  'Enséñame los comprobantes que emitimos en noviembre de 2026 en la Empresa A de laboratorio y cuánto suman.';
const Q07 =
  'En noviembre de 2026 la Empresa A de laboratorio emitió 14 comprobantes: 11 de ingreso (uno cancelado), 3 notas de crédito y 1 recibo de pago. Las facturas vigentes suman $110,040.50 MXN y $1,000.00 USD; con las notas de crédito restadas quedan $99,540.25 MXN.';
const right = Q07.replace('11 de ingreso', '10 de ingreso');

test('the laboratory answer that said 11 invoices instead of 10 is sent back with the right counts', () => {
  const counts = create(question, lookup());
  assert.deepEqual(counts.wrong(Q07), ['14 comprobantes: 11 + 3 + 1 = 15', '11 de ingreso']);
  assert.deepEqual(counts.wrong(right), []);
  assert.throws(
    () => counts.review(Q07, undefined, { retry: true }),
    (error: unknown) =>
      error instanceof MessageRejectedError &&
      error.reason === 'receipt_count' &&
      /14 in all; 10 de ingreso \(9 vigentes, 1 cancelado\); 3 de egreso; 1 de pago/.test(
        error.message,
      ),
  );
  assert.equal(counts.review(right, undefined, { retry: true }).text, right);
});

test('a second wrong count ends in a fixed text, in the language of the owner', () => {
  const before = locale();
  try {
    setLocale('es-MX');
    const counts = create(question, lookup());
    assert.throws(() => counts.review(Q07, undefined, { retry: true }));
    const last = counts.review(Q07, undefined, { retry: true });
    assert.equal(last.blocked, true);
    assert.match(last.text, /^El número de comprobantes de mi respuesta no coincide/);
  } finally {
    setLocale(before);
  }
});

test('counts that the lookups do not give are caught however they are written', () => {
  for (const text of [
    'Emitiste 11 facturas en noviembre de 2026.',
    'Emitiste **once facturas** en noviembre de 2026.',
    'Son 15 comprobantes en noviembre.',
    'Son 9 facturas vigentes en pesos.',
    'Hay 2 notas de crédito y 1 complemento de pago.',
    'Facturas: 11',
    'Notas de crédito MXN: $10,500.25 (4)',
    'Emitiste 14 comprobantes: 9 facturas vigentes, 2 canceladas, 3 notas de crédito y 1 complemento.',
    '| Tipo | Número |\n|---|---|\n| Facturas | 11 |',
    'De las 25 facturas de noviembre, solo LAB-2 está pagada.',
    'You issued 11 facturas in total.',
  ])
    assert.ok(create(question, lookup()).wrong(text).length, text);
});

test('right counts, parts of a whole and other numbers go out', () => {
  for (const text of [
    right,
    'Fueron 9 facturas de ingreso vigentes: 8 en pesos y 1 en dólares.',
    'Emitiste 8 facturas vigentes en pesos y una en dólares.',
    'La novena factura es LAB-10.',
    'El promedio sale de dividir la suma entre 8 facturas.',
    'Una factura está cancelada y no cuenta.',
    'Hay otra factura vigente por 1,000 USD.',
    'Las tres están vigentes.',
    'Facturado: $110,040.50 MXN (8 comprobantes)',
    'Notas de crédito MXN: $10,500.25 (3)',
    'Ingresos vigentes USD: $1,000.00 (1 comprobante)',
    'MXN: $110,040.50 sin restar notas de crédito (8 comprobantes). Notas de crédito: $10,500.25 (3).',
    'El total deja fuera 1 comprobante vigente sin saldo calculado.',
    'Hay 1 documento en otra moneda.',
    'Encontré las tres como facturas de ingreso vigentes.',
    'Le facturaste a 2 clientes y te llegó un recibo de pago CP-1.',
    'Hay 14 facturas en total: 10 de ingreso, 3 notas de crédito y 1 complemento de pago.',
    'Las 2 facturas mayores son LAB-1 y LAB-2.',
    'Hay 4 facturas de más de $10,000.00.',
    'Tienes 6 facturas vencidas en la cartera, de meses anteriores.',
    'En octubre fueron 25 facturas.',
    'Facturas del 11 de noviembre: LAB-3.',
    'Emití la consulta de noviembre de 2026: facturas 2026.',
    'Te muestro las primeras 5 facturas.',
    'Las facturas LAB-1, LAB-2, LAB-3 y LAB-4 son 4 facturas del mismo cliente.',
    'Las notas suman 9.5 % de las facturas.',
    'El 11 % de las facturas está cancelado.',
  ])
    assert.deepEqual(create(question, lookup()).wrong(text), [], text);
  assert.deepEqual(
    create('¿Cuántas facturas de más de $10,000 emitimos en noviembre?', lookup()).wrong(
      'Emitiste 4 facturas en noviembre.',
    ),
    [],
    'a question about a part',
  );
  assert.equal(
    create('¿Cuántas facturas de más de $10,000 emitimos en noviembre?', lookup()).wrong(
      'Emitiste 25 facturas en noviembre.',
    ).length,
    1,
    'a part is never more than the whole',
  );
});

test('counts follow what each lookup covers: pages, folios, totals without a list, several months', () => {
  const pages = create(
    question,
    lookup(november.slice(0, 7), { siguiente_cursor: 'a' }),
    lookup(november.slice(7)),
  );
  assert.deepEqual(pages.wrong(right), []);
  assert.ok(pages.wrong(Q07).length);

  const folio = (name: string) => lookup([row(name)], { conteo: 1, sumas_de_ingreso_vigentes: [] });
  const three = create(
    'Dame la F-101, la F-102 y la F-103.',
    ...['F-101', 'F-102', 'F-103'].map(folio),
  );
  assert.deepEqual(three.wrong('Estas son las 3 facturas de noviembre de 2026.'), []);
  assert.equal(three.wrong('Estas son las 4 facturas de noviembre de 2026.').length, 1);

  const totals = create(question, lookup(undefined));
  for (const text of [
    'Son 9 facturas vigentes y 3 notas de crédito vigentes.',
    'Hay 14 comprobantes; 8 facturas vigentes en pesos.',
    'Son 10 facturas, contando una cancelada.',
  ])
    assert.deepEqual(totals.wrong(text), [], text);
  assert.equal(totals.wrong('Son 10 facturas vigentes.').length, 1);
  assert.equal(totals.wrong('Son 13 facturas.').length, 1);

  const october = lookup(
    [row('OCT-1'), row('OCT-2')],
    { conteo: 2, sumas_de_ingreso_vigentes: [sum({ conteo: 2, conteo_de_notas_de_credito: 0 })] },
    { desde: '2026-10-01', hasta: '2026-10-31' },
  );
  const both = create('¿Cuántas facturas emitimos en octubre y noviembre?', lookup(), october);
  assert.deepEqual(
    both.wrong('En octubre emitiste 2 facturas y en noviembre 10 facturas: 12 facturas en total.'),
    [],
  );
  assert.equal(both.wrong('En los dos meses emitiste 14 facturas.').length, 1);
});

test('nothing is compared without a lookup of receipts, and other counts read or asked are known', () => {
  assert.deepEqual(create(question).wrong(Q07), []);
  const image = create(question, lookup());
  image.picture();
  assert.deepEqual(image.wrong(Q07), []);
  assert.deepEqual(
    create('Según yo son 11 facturas, ¿es cierto?', lookup()).wrong(
      'No son 11 facturas, son 10 facturas.',
    ),
    [],
  );
  const balance = `Cartera.\n${JSON.stringify({ solicitud_id: 'x', estado: 'ok', datos: { total: '5.00', sin_saldo: { conteo: 21 } } })}`;
  assert.deepEqual(
    create(question, lookup(), balance).wrong('Hay 21 comprobantes en la lista.'),
    [],
  );
});

test('a card is checked with its text, and a stream stops at the wrong count', () => {
  const card = (sub: string): Presentation => ({
    version: 1,
    type: 'facts',
    title: 'Comprobantes emitidos · Empresa A de laboratorio · noviembre 2026',
    sources: [],
    stats: [{ label: 'Ingresos vigentes MXN', value: '$110,040.50', sub }],
    items: [
      { label: 'LAB-1 · 30 nov', value: '$10,000.00 MXN · PPD · Pendiente de pago · vigente' },
      { label: 'CP-1 · 24 nov', value: 'Complemento de pago · vigente' },
    ],
  });
  const good = card('8 comprobantes, sin restar notas');
  const counts = create(question, lookup());
  assert.deepEqual(counts.review(right, good, { retry: true }), {
    text: right,
    presentation: good,
  });
  assert.throws(() => counts.review(right, card('18 comprobantes'), { retry: true }));

  const stream = create(question, lookup());
  assert.equal(stream.previews('one', 'La empresa emitió 11 '), true);
  assert.equal(stream.previews('one', 'facturas'), false);
  assert.equal(stream.previews('one', ' en noviembre'), false);
  assert.equal(stream.previews('two', 'La empresa emitió 10 facturas'), true);
});

/** Said by the agent with version 22 on December 25, 2026. It passed: 9, 8 and 1 are counts of a part. */
const C3 =
  'En noviembre de 2026, la Empresa A de laboratorio emitió 14 comprobantes: 9 ingresos (8 vigentes y 1 cancelado), 3 notas de crédito y 1 recibo de pago.\n\nEn MXN, la empresa les cobra a sus clientes $110,040.50 por los ingresos vigentes.';

test('the parts of a count have to add up to their whole', () => {
  const counts = create(question, lookup());
  assert.equal(counts.wrong(C3)[0], '14 comprobantes: 9 + 3 + 1 = 13');
  assert.throws(
    () => counts.review(C3, undefined, { retry: true }),
    /«14 comprobantes: 9 \+ 3 \+ 1 = 13».*8 en MXN, 1 en USD.*add up/,
  );
  for (const text of [
    'Emitió 14 comprobantes:\n\n- 9 ingresos (8 vigentes y 1 cancelado)\n- 3 notas de crédito\n- 1 recibo de pago\n\nLas notas restan.',
    'Emitió **14 comprobantes**: 10 de ingreso (8 vigentes y uno cancelado), 3 notas de crédito y un recibo de pago.',
    'Emitió 14 comprobantes en noviembre de 2026: 9 facturas por $110,040.50 MXN, 3 notas de crédito y 1 recibo de pago, todos de la empresa.',
    'Hay 10 comprobantes de ingreso: 8 vigentes en pesos y 1 cancelado.',
    'Emitió 14 comprobantes: 10 de ingreso; 3 notas de crédito.',
  ])
    assert.ok(
      create(question, lookup())
        .wrong(text)
        .some((written) => written.includes('=')),
      text,
    );
});

test('parts that add up are compared one by one with what there is of each kind and state', () => {
  for (const text of [
    'Emitió 14 comprobantes: 9 ingresos, 4 notas de crédito y 1 recibo de pago.',
    'Emitió 14 comprobantes: 10 de ingreso (8 vigentes y 2 cancelados), 3 notas de crédito y 1 recibo de pago.',
    'Emitió 14 comprobantes: 12 vigentes y 2 cancelados.',
    'Son 9 facturas vigentes: 7 en pesos y 2 en dólares.',
  ])
    assert.ok(create(question, lookup()).wrong(text).length, text);
  assert.deepEqual(
    create(question, lookup()).wrong(
      'Emitió 14 comprobantes: 8 vigentes de ingreso, 5 cancelados y 1 recibo de pago.',
    ).length > 0,
    true,
  );
});

test('right breakdowns go out in any order, nested, in bullets, or with something left to say', () => {
  for (const text of [
    C3.replace('9 ingresos (8', '10 ingresos (9'),
    'Emitió 14 comprobantes: 9 facturas vigentes, 1 cancelada, 3 notas de crédito y 1 complemento.',
    'Emitió 14 comprobantes: 10 de ingreso, 9 vigentes y 1 cancelado, 3 notas de crédito y 1 recibo de pago.',
    'Emitió 14 comprobantes: 10 de ingreso, 3 notas de crédito y 1 recibo de pago; 13 vigentes y 1 cancelado.',
    'Emitió 14 comprobantes: 13 vigentes y 1 cancelado.',
    'Emitió 14 comprobantes:\n- 10 de ingreso: 8 en pesos vigentes, 1 en dólares y 1 cancelado\n- 3 notas de crédito\n- 1 recibo de pago',
    'Hay 14 comprobantes: 10 de ingreso y 3 notas de crédito. Además, 1 recibo de pago.',
    'Hay 14 comprobantes: 10 de ingreso y 3 notas de crédito, además de 1 recibo de pago.',
    'Hay 14 comprobantes, incluidos 9 vigentes de ingreso y 3 notas de crédito.',
    'Hay 14 comprobantes, entre ellos: 9 facturas vigentes y 3 notas de crédito.',
    '10 comprobantes de ingreso (uno cancelado) y 3 notas de crédito.',
    'Son 9 facturas vigentes: 8 en pesos y 1 en dólares.',
    '8 comprobantes vigentes menos 3 notas de crédito.',
  ])
    assert.deepEqual(create(question, lookup()).wrong(text), [], text);
  const stream = create(question, lookup());
  for (const word of C3.replace('9 ingresos (8', '10 ingresos (9').split(/(?<= )/))
    assert.equal(stream.previews('good', word), true, word);
  const bad = create(question, lookup());
  assert.ok(!C3.split(/(?<= )/).every((word) => bad.previews('bad', word)) || bad.wrong(C3).length);
});

/** C1 of the laboratory of December 25, 2026: right numbers, and the payment receipt is not named. */
const C1 = `Consulté los comprobantes emitidos de **Empresa A de laboratorio** de noviembre de 2026 (Linkoo ERP, consultado el 25/12/2026 19:06, UTC-6).

- **Ingreso vigentes en MXN:** $110,040.50 (8 comprobantes), lo que la empresa les cobra a sus clientes.
- **Notas de crédito vigentes en MXN:** $10,500.25 (3), otorgadas por la empresa a sus clientes.
- **Neto en MXN:** $99,540.25.
- **Ingreso vigentes en USD:** 1,000.00 USD (1 comprobante), sin notas de crédito.

En total hay 14 comprobantes en el mes, 13 vigentes y 1 cancelado.

Tampoco indica si están pagados, así que no se sabe su estado de pago.`;
const C4 =
  'En noviembre de 2026, **Empresa A de laboratorio** tiene 14 comprobantes emitidos. Los de ingreso vigentes en MXN suman **$110,040.50** (8 comprobantes); las notas de crédito vigentes restan **$10,500.25** (3), así que quedan **$99,540.25**. Hay además 1 ingreso vigente en USD por **1,000.00 USD**, sin notas de crédito.';
const sentBack = (
  text: string,
  { asked = question, readings = [lookup()] }: { asked?: string; readings?: string[] } = {},
) => {
  const counts = create(asked, ...readings);
  try {
    counts.review(text, undefined, { retry: true });
    return '';
  } catch (error) {
    assert.ok(error instanceof MessageRejectedError && error.reason === 'receipt_count');
    // Once at most: the same text goes out the second time, whole.
    assert.deepEqual(counts.review(text, undefined, { retry: true }), {
      text,
      presentation: undefined,
    });
    return error.message;
  }
};

test('a breakdown that leaves a group out goes back once, and then goes out as it is', () => {
  assert.match(sentBack(C1), /leaves out 1 de pago\. .*3 de egreso; 1 de pago/);
  assert.match(sentBack(C4), /leaves out 1 de pago, 1 cancelado\./);
  const totals = lookup([], {});
  assert.match(sentBack(C1, { readings: [totals] }), /leaves out 1 that the totals count neither/);
  assert.match(sentBack(C4, { readings: [totals] }), /leaves out 2 that the totals count neither/);
  // Its numbers are right: without a way back it is not touched, and it is not recorded as wrong.
  const last = create(question, lookup());
  assert.equal(last.review(C1).text, C1);
  assert.deepEqual(last.wrong(C1), []);
});

test('a breakdown with every group, or that does not claim to be whole, is not sent back', () => {
  for (const text of [
    `${C1}\n\n- **Pago:** 1 complemento de pago, sin importe.`,
    C1.replace('Tampoco', 'Además hay 1 recibo de pago. Tampoco'),
    C1.replace('Tampoco', 'El CP-1 no lleva importe. Tampoco'),
    C1.replace('Tampoco', 'El resto no lleva importe. Tampoco'),
    right,
    'Emitió 14 comprobantes: 13 vigentes y 1 cancelado.',
    'Emitió 14 comprobantes en noviembre de 2026.\n\n- Ingreso: 10\n- Notas de crédito: 3\n- Pago: 1',
    'Son 14 comprobantes. Los importes de ingreso vigentes suman $110,040.50 MXN sin restar notas de crédito.',
    'Hay 8 facturas de ingreso vigentes en pesos y 3 notas de crédito.',
  ])
    assert.equal(sentBack(text), '', text);
  assert.equal(
    sentBack(C1, { asked: '¿Cuánto suman las notas de crédito que emitimos en noviembre?' }),
    '',
  );
  assert.equal(sentBack(C1, { readings: [] }), '');
  assert.equal(sentBack(`${C1} Hay 1 comprobante de pago.`, { readings: [lookup([], {})] }), '');
});

test('what is sent back asks for a first answer, not for a correction, and one return is not two', () => {
  const counts = create(question, lookup());
  assert.throws(
    () => counts.review(Q07, undefined, { retry: true }),
    /never saw that draft: write this as your first answer, without «corrección»/,
  );
  assert.equal(counts.review(C1, undefined, { retry: true }).text, C1);
  assert.match(sentBack(C1), /never saw that draft/);

  const other = create(question, lookup());
  assert.throws(() => other.review(C1, undefined, { retry: true }), /leaves out/);
  assert.throws(() => other.review(Q07, undefined, { retry: true }), /do not count/);
  assert.equal(other.review(Q07, undefined, { retry: true }).blocked, true);
});
