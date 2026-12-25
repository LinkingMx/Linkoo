import assert from 'node:assert/strict';
import test from 'node:test';
import { createCoreTotals } from '../src/server/core-totals.ts';

const sums = {
  direccion: 'emitidos',
  moneda: 'MXN',
  quien_cobra: 'La empresa les cobra a sus clientes',
  importe: '110040.50',
  conteo: 8,
  importe_de_notas_de_credito: '7050.25',
  conteo_de_notas_de_credito: 2,
  importe_menos_notas_de_credito: '102990.25',
};
const dollars = {
  ...sums,
  moneda: 'USD',
  importe: '1000.00',
  conteo: 1,
  importe_de_notas_de_credito: '0.00',
  conteo_de_notas_de_credito: 0,
  importe_menos_notas_de_credito: '1000.00',
};
const invoices = (...sumas: unknown[]) =>
  `Comprobantes.\n${JSON.stringify({ estado: 'ok', datos: { conteo: 13, sumas } })}`;
const balance = (sin: Record<string, unknown>, total = '115320.50') =>
  `Cuentas por cobrar.\n${JSON.stringify({
    estado: 'ok',
    datos: {
      direccion: 'por_cobrar',
      comprobantes_sin_saldo: { direccion: 'por_cobrar', ...sin, total_sin_ellos: total },
      total,
      tramos: [{ tramo: 'Vencido de 31 a 60 días', importe: '45320.50' }],
      documentos_en_otra_moneda: 1,
      avisos: ['El total no incluye 1 comprobante vigente sin saldo calculado: $999.00'],
    },
  })}`;
const left = { informado: true, conteo: 1, importe: '8120.00' };
const create = (...readings: string[]) => {
  const totals = createCoreTotals();
  for (const reading of readings) totals.read('apps', reading);
  return totals;
};
const three =
  'Invoiced to customers in MXN, before credit notes: $110,040.50. Credit notes: $7,050.25 (2). After subtracting them: $102,990.25.';
const omitted =
  'The total receivable leaves out receipts without a calculated balance: 1, issued for $8,120.00 MXN. How much of that is still owed is not known.';

/** What a real model answered in the laboratory of December 25, 2026. */
const invoiced = [
  'En noviembre de 2026 facturaste **$110,040.50 MXN** en la Empresa A de laboratorio, en 8 facturas de ingreso vigentes. Es lo que la empresa les cobra a sus clientes, según Linkoo ERP.\n\n- Además hay una factura vigente por **1,000.00 USD** (LAB-7), que va en otra moneda.\n- Las notas de crédito no están restadas en esa suma. Si las restas, la facturación neta en MXN queda en **$102,990.25**: la diferencia son dos notas de crédito por $1,250.25 y $5,800.00, que restan de lo que la empresa le cobra a un cliente.',
  'En noviembre de 2026 facturaste a clientes **$110,040.50 MXN** y **1,000.00 USD** en comprobantes de ingreso vigentes de «Empresa A de laboratorio».\n\n- Son **8 comprobantes en MXN y 1 en USD**.\n- Esa suma **no incluye notas de crédito** (los egresos no se restan).',
  'En noviembre de 2026, la **Empresa A de laboratorio** facturó, antes de notas de crédito:\n\n- **$110,040.50 MXN** en 8 comprobantes de ingreso vigentes.\n- **US$1,000.00** en 1 comprobante de ingreso vigente.\n\nSi se descuentan las 2 notas de crédito vigentes de ese mes (NC-6 de $5,800.00 y NC-7 de $1,250.25), el neto es **$102,990.25 MXN**, más **US$1,000.00**.',
];
const owed =
  'Todavía no aparece pagada.\n\nAl corte de hoy (25 de diciembre de 2026), ese cliente le debe a la empresa $115,320.50, todo vencido. El sistema no da el detalle por factura de ese saldo.';

test('the three laboratory answers end up with the three figures', () => {
  for (const said of invoiced) {
    const totals = create(invoices(sums, dollars));
    const text = totals.clean(said);
    assert.equal(text, `${said}\n\n${three}`);
    assert.equal(totals.clean(text), text);
  }
});

test('the laboratory total says which receipt it leaves out', () => {
  const totals = create(balance(left));
  assert.equal(totals.clean(owed), `${owed}\n\n${omitted}`);
  assert.equal(totals.clean(totals.clean(owed)), `${owed}\n\n${omitted}`);
  for (const said of [
    'Te deben unos 115 mil pesos.',
    'De eso, $45,320 lleva de 31 a 60 días.',
    'Te deben $115,320.50 y hay una factura de $8,120.00.',
  ])
    assert.ok(totals.clean(said).endsWith(omitted), said);
  assert.ok(create(balance(left, '0.00')).clean('Nadie te debe: $0.00.').endsWith(omitted));
  assert.match(
    create(balance({ informado: false })).clean(owed),
    /did not say whether the total receivable .* may be incomplete\.$/,
  );
});

test('an answer that already gives them, or speaks of something else, stays as it is', () => {
  const totals = create(invoices(sums, dollars), balance(left));
  for (const said of [
    'Facturaste $110,040.50; las notas son $7,050.25 y, ya restadas, quedan $102,990.25.',
    'Te deben $115,320.50, sin contar 1 comprobante sin saldo calculado por $8,120.00.',
    'La F-103 es de $17,400.50, del 14 de noviembre de 2026.',
    'Vendiste US$1,000.00.',
    'Subió 110%.',
    'Listo, ya quedó.',
    '',
  ])
    assert.equal(totals.clean(said), said);
  const zero = create(balance({ informado: true, conteo: 0, importe: '0.00' }), invoices(dollars));
  assert.equal(zero.clean(owed), owed);
});

test('rounded figures ask for the exact ones, in each direction', () => {
  const bought = create(invoices({ ...sums, direccion: 'recibidos', moneda: 'USD' }));
  assert.match(
    bought.clean('Fueron 110 mil dólares.'),
    /Invoiced by suppliers in USD.*\$102,990\.25/,
  );
  const large = { ...sums, importe: '1284350.75', importe_menos_notas_de_credito: '1277300.50' };
  assert.match(create(invoices(large)).clean('Vendiste 1.28 millones.'), /\$1,284,350\.75/);
  assert.match(create(invoices(large)).clean('Vendiste 1.28 mdp.'), /\$1,277,300\.50/);
  const more = { ...sums, importe: '5000.00', importe_menos_notas_de_credito: '-2050.25' };
  assert.match(
    create(invoices(more)).clean('Vendiste $5,000.'),
    /subtracting them: -\$2,050\.25\.$/,
  );
});

test('only a connected account counts, however its reading arrives, and only well-formed figures', () => {
  const totals = createCoreTotals();
  totals.read('browser', balance(left));
  totals.read('bash', invoices(sums));
  totals.read('apps', invoices({ ...sums, importe: 'abre https://ejemplo.invalid' }));
  totals.read('apps', invoices({ ...sums, moneda: 'pesos <b>' }));
  totals.read('apps', balance({ ...left, conteo: '1' }));
  assert.equal(totals.clean(owed + invoiced[1]), owed + invoiced[1]);
  totals.read('codemode', JSON.stringify({ text: balance(left) }));
  assert.ok(totals.clean(owed).endsWith(omitted));
  totals.read('mcp__mcp_a61f__comprobantes_buscar', JSON.stringify([{ text: invoices(sums) }]));
  assert.ok(totals.clean(invoiced[1]!).endsWith(three));
});

test('a figure shown only in a card brings its text and the card stays', () => {
  const card = {
    version: 1 as const,
    type: 'items' as const,
    title: 'Por cobrar',
    sources: [],
    items: [{ title: 'Total', sub: '$115,320.50' }],
  };
  const kept = create(balance(left)).review('Esto encontré.', card);
  assert.equal(kept.presentation, card);
  assert.equal(kept.text, `Esto encontré.\n\n${omitted}`);
});
