import assert from 'node:assert/strict';
import test from 'node:test';
import { createDebtDirection } from '../src/server/debt-direction.ts';
import type { Presentation } from '../src/shared/presentation.ts';

/** The balances of the laboratory company on December 25, 2026, as Core answers them. */
const balance = (
  direccion: 'por_cobrar' | 'por_pagar',
  total: string,
  terceros: Array<[string, string]>,
  tramos: string[] = [],
) =>
  `Saldos.\n${JSON.stringify({
    solicitud_id: `s-${direccion}`,
    estado: 'ok',
    alcance: { razon_social: { id: 'empresa-a', nombre: 'Empresa A de laboratorio' } },
    datos: {
      direccion,
      corte: '2026-12-25',
      quien_debe:
        direccion === 'por_cobrar'
          ? 'Los clientes le deben a la empresa'
          : 'La empresa les debe a sus proveedores',
      total,
      tramos: tramos.map((importe) => ({ tramo: 'Más de 90 días', importe })),
      anticipos: '0.00',
      terceros: terceros.map(([tercero, total]) => ({ tercero, total, vencido: total })),
    },
  })}`;
const payable = balance(
  'por_pagar',
  '16500.00',
  [['[tercero-NRAU5H]', '16500.00']],
  ['0.00', '9900.00'],
);
const receivable = balance('por_cobrar', '202320.50', [
  ['[tercero-2KXT63]', '115320.50'],
  ['[tercero-MRMV4H]', '87000.00'],
]);
const create = (...readings: string[]) => {
  const debts = createDebtDirection();
  for (const reading of readings) debts.read('codemode', reading);
  return debts;
};

/** Said by the agent on December 25, 2026: the first line is right and the second one is the other way round. */
const Z2 =
  'Al **25 de diciembre de 2026**, **Empresa A de laboratorio** debe **$16,500.00 MXN** a sus proveedores en cuentas por pagar.\n\nA quién le debe: **[tercero-NRAU5H]** le debe $16,500.00, todo vencido.';

test('the laboratory answer that turned a debt round is written the right way', () => {
  assert.equal(
    create(payable).clean(Z2),
    Z2.replace('**[tercero-NRAU5H]** le debe', 'a **[tercero-NRAU5H]** la empresa le debe'),
  );
  assert.equal(
    create(payable, receivable).clean(create(payable).clean(Z2)),
    create(payable).clean(Z2),
  );
});

test('who owes is the one the balances say, however the sentence goes', () => {
  for (const [wrong, right] of [
    [
      '[tercero-NRAU5H] te debe **$16,500.00 MXN** a la empresa, todo vencido.',
      'A [tercero-NRAU5H] la empresa le debe **$16,500.00 MXN**, todo vencido.',
    ],
    [
      'El proveedor [tercero-NRAU5H] le debe a Empresa A de laboratorio $16,500.00.',
      'Al proveedor [tercero-NRAU5H] la empresa le debe $16,500.00.',
    ],
    ['Tus proveedores te deben $16,500.00.', 'La empresa les debe a sus proveedores $16,500.00.'],
    ['Al corte te deben **$16,500.00**.', 'Al corte debes **$16,500.00**.'],
    [
      'La empresa le debe $87,000.00 a [tercero-MRMV4H].',
      '[tercero-MRMV4H] le debe a la empresa $87,000.00.',
    ],
    [
      'Debes a tus clientes $202,320.50 MXN.',
      'Los clientes le deben a la empresa $202,320.50 MXN.',
    ],
    [
      '**Empresa A de laboratorio** debe **$202,320.50 MXN**.',
      'Los clientes le deben a la empresa **$202,320.50 MXN**.',
    ],
    ['Tienes $16,500.00 MXN por cobrar.', 'Tienes $16,500.00 MXN por pagar.'],
    ['Cuentas por pagar: $202,320.50', 'Cuentas por cobrar: $202,320.50'],
  ] as const)
    assert.equal(create(payable, receivable).clean(wrong), right);
});

test('right sentences, other figures and turns without balances stay as they are', () => {
  for (const text of [
    'Al corte del **25 de diciembre de 2026**, los clientes le deben a **Empresa A de laboratorio** **$202,320.50 MXN** en cuentas por cobrar.',
    'Por cliente: **[tercero-2KXT63]** debe $115,320.50 y **[tercero-MRMV4H]** debe $87,000.00.',
    '[tercero-MRMV4H] le debe a Empresa A de laboratorio $87,000.00.',
    'Al 25 de diciembre **Empresa A de laboratorio** debe **$16,500.00 MXN** a sus proveedores.',
    'A [tercero-NRAU5H] la empresa le debe $16,500.00 y a [tercero-NRAU5H] le debes $9,900.00.',
    'De lo que te deben hay $202,320.50 por cobrar. Si solo te paga el 70%, son $141,624.35.',
    '**Por cobrar:** $202,320.50 que los clientes le deben a la empresa.\n- **Por pagar:** $16,500.00 que la empresa les debe a proveedores.',
    'Te deben $202,320.50 y debes $16,500.00: la diferencia a tu favor es de $185,820.50.',
    'A [tercero-MRMV4H] le quedan $87,000.00 por pagar.',
    '[tercero-NRAU5H] no debe $16,500.00 a la empresa.',
    'La empresa le debe al banco $8,900.00.',
    '[tercero-NRAU5H] te debe la nota de crédito por $1,250.25.',
  ])
    assert.equal(create(payable, receivable).clean(text), text);
  assert.equal(create().clean(Z2), Z2);
  // The same party and the same figure on both sides: the balances do not settle it.
  const both = create(
    balance('por_pagar', '500.00', [['[tercero-NRAU5H]', '500.00']]),
    balance('por_cobrar', '500.00', [['[tercero-NRAU5H]', '500.00']]),
  );
  assert.equal(
    both.clean('[tercero-NRAU5H] le debe $500.00.'),
    '[tercero-NRAU5H] le debe $500.00.',
  );
});

test('a card says it the same way, and a stream stops at the sentence turned round', () => {
  const card: Presentation = {
    version: 1,
    type: 'facts',
    title: 'Por pagar',
    sources: [],
    stats: [{ label: 'Te deben (MXN)', value: '$16,500.00' }],
    items: [
      { label: 'Por cobrar', value: '$202,320.50' },
      { label: 'A quién', value: '[tercero-NRAU5H] le debe $16,500.00' },
    ],
  };
  assert.deepEqual(create(payable, receivable).review('Listo.', card), {
    text: 'Listo.',
    presentation: {
      ...card,
      stats: [{ label: 'Debes (MXN)', value: '$16,500.00' }],
      items: [
        { label: 'Por cobrar', value: '$202,320.50' },
        { label: 'A quién', value: 'A [tercero-NRAU5H] la empresa le debe $16,500.00' },
      ],
    },
  });
  const stream = create(payable);
  const words = Z2.split(/(?<= )/);
  assert.equal(
    words.every((word) => stream.previews('one', word)),
    false,
  );
  assert.equal(stream.previews('two', Z2.split('\n')[0]!), true);
});
