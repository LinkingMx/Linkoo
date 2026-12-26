import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { MessageRejectedError } from '../src/ports/agent.ts';
import { createPaymentStates } from '../src/server/payment-state.ts';

const unknown = 'It is not known whether this is paid or still owed';
const sale = /payment complement your company issued \(Emitidos\)/;
const purchase = /payment complement the supplier sent \(Recibidos\)/;
const receipt = (serie_folio: string, rest: Record<string, unknown> = {}) => ({
  id: serie_folio,
  fecha: '2026-11-10',
  serie_folio,
  tercero: '[tercero-4322FC]',
  direccion: 'emitidos',
  tipo: 'ingreso',
  quien_cobra: 'La empresa le cobra a [tercero-4322FC]',
  total: '20000.00',
  moneda: 'MXN',
  estado: 'vigente',
  tiene_poliza: false,
  ...rest,
});
const listed = [
  receipt('LAB-2'),
  receipt('LAB-4', { estado_de_pago: 'Pendiente de pago' }),
  receipt('LAB-20', { estado_de_pago: 'Pagado', total: '500.00' }),
  receipt('LAB-8', { estado: 'cancelado' }),
  receipt('N-3', { tipo: 'egreso', total: '3450.00' }),
  receipt('P-1', { tipo: 'pago', total: '0.00' }),
  receipt('C-7', { direccion: 'recibidos', estado_de_pago: 'No se sabe si está pagado' }),
  receipt('1234'),
];
const reading = (comprobantes: unknown[]) =>
  `Comprobantes de la empresa.\n${JSON.stringify({ estado: 'ok', datos: { comprobantes } })}`;
const create = (asked = '', comprobantes: unknown[] = listed, threadId: string = randomUUID()) => {
  const states = createPaymentStates({ threadId });
  states.hear(asked);
  if (comprobantes.length) states.read('apps', reading(comprobantes));
  return states;
};
const wasPaid = 'De la LAB-2, ¿ya me pagaron esa factura?';
const creditNote =
  '¿Cuánto me descuenta la nota de crédito N-3 de noviembre de 2026 en la Empresa A de laboratorio?';

const laboratory = [
  {
    asked: wasPaid,
    said: 'No. Al corte del **25 de diciembre de 2026**, la factura **LAB-2** sigue pendiente de cobro.\n\n- **Factura:** LAB-2, emitida el 10 de noviembre de 2026 por **$20,000.00 MXN** a [tercero-4322FC], vigente.\n- **Cuentas por cobrar:** [tercero-4322FC] le debe a Empresa A de laboratorio **$87,000.00 MXN**, todo vencido. De ese saldo, **$20,000.00** está en el tramo vencido de 31 a 60 días, que coincide con el monto de la LAB-2.\n- **Pagos:** no aparece ningún comprobante de pago recibido de ese cliente entre el 1 de noviembre y el 25 de diciembre de 2026.\n\nLa antigüedad de saldos no desglosa por número de factura, pero no hay registro de pago que liquide la LAB-2. Fuente: Linkoo ERP · Cuentas por cobrar y Comprobantes fiscales, consultado el 25/12/2026 07:55 (UTC-6).',
    kept: '- **Factura:** LAB-2, emitida el 10 de noviembre de 2026 por **$20,000.00 MXN** a [tercero-4322FC], vigente.\n- **Cuentas por cobrar:** [tercero-4322FC] le debe a Empresa A de laboratorio **$87,000.00 MXN**, todo vencido. De ese saldo, **$20,000.00** está en el tramo vencido de 31 a 60 días.\n\nLa antigüedad de saldos no desglosa por número de factura. Fuente: Linkoo ERP · Cuentas por cobrar y Comprobantes fiscales, consultado el 25/12/2026 07:55 (UTC-6).',
  },
  {
    asked: wasPaid,
    said: 'No. Al día de hoy, 25 de diciembre de 2026, la factura **LAB-2** sigue pendiente de cobro.\n\n- **Factura:** LAB-2, emitida el 10 de noviembre de 2026 por **$20,000.00 MXN** a [tercero-4322FC], vigente.\n- **Cuentas por cobrar:** [tercero-4322FC] le debe a Empresa A de laboratorio **$87,000.00 MXN**, todo vencido. En ese saldo hay un tramo de **$20,000.00** con 31 a 60 días de vencido, que coincide con el monto de la LAB-2.\n- **Pagos:** no hay ningún comprobante de pago recibido de ese cliente entre el 1 de noviembre y el 25 de diciembre de 2026.\n\nLa antigüedad de saldos no desglosa por número de factura, así que la coincidencia es por monto y plazo, pero no hay registro de pago que liquide la LAB-2.\n\nFuente: Linkoo ERP · Cuentas por cobrar y Comprobantes fiscales, consultado el 25/12/2026 a las 08:01 (UTC-6).',
    kept: '- **Factura:** LAB-2, emitida el 10 de noviembre de 2026 por **$20,000.00 MXN** a [tercero-4322FC], vigente.\n- **Cuentas por cobrar:** [tercero-4322FC] le debe a Empresa A de laboratorio **$87,000.00 MXN**, todo vencido. En ese saldo hay un tramo de **$20,000.00** con 31 a 60 días de vencido.\n\nLa antigüedad de saldos no desglosa por número de factura.\n\nFuente: Linkoo ERP · Cuentas por cobrar y Comprobantes fiscales, consultado el 25/12/2026 a las 08:01 (UTC-6).',
  },
  {
    asked: creditNote,
    said: 'La nota de crédito **N-3**, emitida el 20 de noviembre de 2026 por **Empresa A de laboratorio**, descuenta **$3,450.00 MXN**.\n\n- Es un comprobante de egreso vigente, emitido a **[tercero-4322FC]**: resta ese monto de lo que la empresa le cobra a ese cliente.\n- No tiene póliza y está sin pagar; la lectura no dice si ya se pagó.\n\nQuiere decir que reduce en $3,450.00 lo que ese cliente debe a la empresa. Solo existe una nota N-3 en noviembre de 2026 para esta razón social.',
    kept: 'La nota de crédito **N-3**, emitida el 20 de noviembre de 2026 por **Empresa A de laboratorio**, descuenta **$3,450.00 MXN**.\n\n- Es un comprobante de egreso vigente, emitido a **[tercero-4322FC]**: resta ese monto de lo que la empresa le cobra a ese cliente.\n- No tiene póliza; la lectura no dice si ya se pagó.\n\nQuiere decir que reduce en $3,450.00 lo que ese cliente debe a la empresa. Solo existe una nota N-3 en noviembre de 2026 para esta razón social.',
  },
  {
    asked: wasPaid,
    said: 'Todo indica que **todavía no te la pagan**.\n\n- **LAB-2**: emitida el 10 de noviembre de 2026, la empresa le cobra **$20,000.00 MXN** a [tercero-T4N7ZZ], vigente.\n- Las cuentas por cobrar al 25 de diciembre muestran que ese cliente te debe **$87,000.00 MXN**, todo vencido, y hay exactamente **$20,000.00 vencidos de 31 a 60 días**, que coinciden con el monto y la fecha de LAB-2.\n- No hay complementos de pago emitidos a ese cliente entre el 1 de noviembre y el 25 de diciembre.\n\nOjo: el registro de la factura no trae un estado de pago explícito («no dice si está pagado»); lo anterior sale de las cuentas por cobrar y de que no hay complemento. Para confirmarlo al 100%, revisa Linkoo ERP en **Facturación > Comprobantes**, columna «Pago».\n\nFuente: Linkoo ERP · Comprobantes fiscales y Cuentas por cobrar, consultado el 25/12/2026 11:30 (UTC-6).',
    kept: '- **LAB-2**: emitida el 10 de noviembre de 2026, la empresa le cobra **$20,000.00 MXN** a [tercero-T4N7ZZ], vigente.\n- Las cuentas por cobrar al 25 de diciembre muestran que ese cliente te debe **$87,000.00 MXN**, todo vencido, y hay exactamente **$20,000.00 vencidos de 31 a 60 días**, que coinciden con el monto y la fecha de LAB-2.\n- No hay complementos de pago emitidos a ese cliente entre el 1 de noviembre y el 25 de diciembre.\n\nOjo: el registro de la factura no trae un estado de pago explícito («no dice si está pagado»); lo anterior sale de las cuentas por cobrar y de que no hay complemento. Para confirmarlo al 100%, revisa Linkoo ERP en **Facturación > Comprobantes**, columna «Pago».\n\nFuente: Linkoo ERP · Comprobantes fiscales y Cuentas por cobrar, consultado el 25/12/2026 11:30 (UTC-6).',
  },
  {
    asked: wasPaid,
    said: 'Todo indica que **todavía no te la pagan**.\n\n- **LAB-2**: emitida el 10 de noviembre de 2026 por **$20,000.00 MXN**; la empresa le cobra a **[tercero-T4N7ZZ]** y está vigente.\n- Al **25 de diciembre de 2026**, ese cliente le debe a la empresa **$87,000.00**, todo vencido. En el tramo de **31 a 60 días vencidos** hay exactamente **$20,000.00**, que coincide con el monto y la fecha de LAB-2.\n- No hay complementos de pago emitidos por la empresa entre el 1 de noviembre y el 25 de diciembre de 2026.\n\nEl comprobante no trae un estado de pago explícito («no dice si está pagado»); lo anterior se basa en las cuentas por cobrar y en que no hay complemento de pago. Para confirmarlo al 100%, revisa en Linkoo ERP **Facturación > Comprobantes**, columna «Pago».\n\nFuente: Linkoo ERP · Comprobantes fiscales y Cuentas por cobrar, consultado el 25/12/2026 11:31 (UTC-6).',
    kept: '- **LAB-2**: emitida el 10 de noviembre de 2026 por **$20,000.00 MXN**; la empresa le cobra a **[tercero-T4N7ZZ]** y está vigente.\n- Al **25 de diciembre de 2026**, ese cliente le debe a la empresa **$87,000.00**, todo vencido. En el tramo de **31 a 60 días vencidos** hay exactamente **$20,000.00**, que coincide con el monto y la fecha de LAB-2.\n- No hay complementos de pago emitidos por la empresa entre el 1 de noviembre y el 25 de diciembre de 2026.\n\nEl comprobante no trae un estado de pago explícito («no dice si está pagado»); lo anterior se basa en las cuentas por cobrar y en que no hay complemento de pago. Para confirmarlo al 100%, revisa en Linkoo ERP **Facturación > Comprobantes**, columna «Pago».\n\nFuente: Linkoo ERP · Comprobantes fiscales y Cuentas por cobrar, consultado el 25/12/2026 11:31 (UTC-6).',
  },
];

for (const [index, { asked, said, kept }] of laboratory.entries())
  test(`laboratory answer ${index + 1} goes back once and then loses only the payment state`, () => {
    const states = create(asked);
    assert.throws(
      () => states.review(said, undefined, { retry: true }),
      (error) =>
        error instanceof MessageRejectedError &&
        error.reason === 'unknown_payment' &&
        /Emitidos.*Recibidos/.test(error.message),
    );
    const { text } = states.review(said, undefined, { retry: true });
    if (asked === wasPaid) {
      assert.ok(text.includes(`${unknown}: LAB-2.`));
      assert.match(text, /Facturación > Comprobantes, column “Pago”/);
      assert.match(text, sale);
      assert.doesNotMatch(text, purchase);
      assert.ok(text.endsWith(kept));
    } else assert.equal(text, kept);
    assert.equal(states.clean(text), text);
  });

test('no wording calls a receipt paid or pending when nobody knows', () => {
  for (const said of [
    'No. Sigue pendiente.',
    'Sí, ya te la pagaron.',
    'Todavía no la han pagado.',
    'Aún no.',
    'La LAB-2 está pagada.',
    'La factura LAB 2 no ha sido pagada.',
    'La LAB-2 sigue por cobrar.',
    'Falta que te paguen la LAB-2.',
    'Ya cobraste la LAB-2.',
    'El cliente no ha pagado la LAB-2.',
    'La LAB-2 fue cubierta con el pago del 3 de diciembre.',
    'La LAB-2 forma parte del saldo vencido.',
    'El saldo de la LAB-2 es de $20,000.00.',
    'No hay ningún pago registrado, así que te la deben.',
    'The invoice LAB-2 is still unpaid.',
    'La C-7 está sin pagar.',
    'La factura 1234 está pagada.',
    'La LAB-2 no está pagada.',
    'La LAB-2 no está pagada ni vencida.',
    'Linkoo ERP marca la LAB-2 como pagada.',
    'Linkoo ERP la marca como pendiente.',
    'No. Linkoo ERP no la marca como pagada.',
    'Puedo confirmar que la LAB-2 está pagada.',
    'Te puedo asegurar que sigue pendiente.',
    'No hay duda de que la LAB-2 está pagada.',
    'La lectura no dice nada, está pendiente.',
    'No sé si hubo complemento, está pagada.',
    'Todo indica que **todavía no te la pagan**.',
    'Aún no te pagan la LAB-2.',
    'La LAB-2 todavía no la cobras.',
    'Parece que sigue sin pagarse.',
    'La LAB-2 sigue sin que te la paguen.',
    'Lo más probable es que no te la paguen todavía.',
    'Al parecer, aún no has recibido el pago.',
    'El cliente todavía no te paga.',
    'Todo indica que no.',
    'Ya te la pagan.',
    'La C-7 aún no la pagas.',
    'La LAB-2 es parte de lo que te deben.',
    'La LAB-2 no se descuenta de lo que te deben: te la deben.',
    'La LAB-2 suma a lo que te deben.',
  ]) {
    const states = create(wasPaid);
    assert.ok(states.claims(said), said);
    const text = states.clean(said);
    assert.ok(text.includes(unknown), said);
    assert.equal(states.claims(text), false, text);
  }
});

test('a doubt covers its own phrase and never what is concluded from it', () => {
  for (const [said, kept] of [
    [
      'No sé si la LAB-2 está pagada, pero sigue pendiente de cobro.',
      'No sé si la LAB-2 está pagada.',
    ],
    ['Linkoo ERP no la marca como pagada, así que sigue pendiente.'],
    ['Linkoo ERP no la marca como pagada así que sigue pendiente.'],
    ['Linkoo ERP no la marca como pagada porque sigue pendiente.'],
    ['Linkoo ERP no la marca como pagada sino como pendiente.'],
    ['Linkoo ERP no la marca como pagada; está pendiente.'],
    ['Linkoo ERP no la marca como pagada y sigue pendiente.'],
    ['No dice si está pagada: sigue pendiente.'],
    ['No está marcada como pagada, sigue pendiente.'],
    ['No está marcada como pagada y sigue pendiente.'],
    ['No está marcada como pagada, así que está pendiente.'],
    ['Eso no la vuelve pagada; sigue pendiente.'],
    ['Eso no la vuelve pagada, sigue pendiente.'],
    ['No dice que esté pagada, es decir, está pendiente.'],
  ] as const) {
    const states = create(wasPaid);
    assert.ok(states.claims(said), said);
    const text = states.clean(said);
    if (kept) assert.equal(text, kept);
    assert.equal(states.claims(text), false, text);
    assert.doesNotMatch(text, /sigue pendiente|está pendiente|como pendiente/);
  }
});

const honest = [
  'No se sabe. Linkoo ERP no marca la nota de crédito N-3 como pagada ni como pendiente: dice «No se sabe si está pagado».',
  'No se puede saber. Linkoo ERP no la marca como pagada ni como pendiente: dice **«No se sabe si está pagado»**.\n\n- **No hay complementos de pago emitidos** para ese cliente entre el 1 de noviembre y el 25 de diciembre de 2026. Eso no prueba que siga pendiente.\n- [tercero-AJTIN9] le debe a la empresa **$87,000.00 MXN** al 25 de diciembre de 2026, todo vencido, con **$20,000.00** en el tramo de 31 a 60 días. Ese saldo no confirma qué factura está pagada.',
  '**No se puede afirmar que esté pendiente.** Linkoo ERP no la marca como pendiente ni como pagada: dice **«No se sabe si está pagado»**.',
  '**No se sabe.** La consulta a Linkoo ERP no dice con certeza si **N-3** está pagada: no la marca como pagada ni como pendiente.',
  'No se sabe. La consulta a Linkoo ERP no dice con certeza si **N-3** está pagada: la marca como **«No se sabe si está pagado»**, que no es lo mismo que pendiente ni que pagada.',
  'No. La consulta anterior no dice que esté pendiente ni que esté pagada: dice **«No se sabe si está pagado»**. Es un estado sin información de pago, no un estado de pendiente.',
  'No puedo decirte si está pagada o pendiente: en la consulta anterior los comprobantes aparecían como **«No se sabe si está pagado»**, así que Linkoo ERP no me confirmó ninguno de los dos estados.',
  'No se sabe. Linkoo ERP no dice con certeza si la nota de crédito **N-3** (20 de noviembre de 2026, egreso por **$3,450.00 MXN**, que resta de lo que la empresa le cobra a [tercero-AJTIN9]) está pagada: aparece como **«No se sabe si está pagado»**.\n\nQue el importe coincida con un saldo no lo prueba.',
];
/** Correct sentences the laboratory of packages 13 and 14 lost: they deny a state, they do not claim one. */
const denied = [
  'No se puede saber con esos datos. Linkoo ERP marca la nota de crédito **N-3** (20 de noviembre de 2026, $3,450.00 MXN) como **"No se sabe si está pagado"**, y eso no es lo mismo que pendiente ni que pagada.\n\nLo que sí revisé:\n\n- No hay complementos de pago emitidos para `[tercero-XAMHYP]` entre el 1 de noviembre y el 25 de diciembre de 2026, pero no encontrarlos tampoco prueba que siga pendiente.\n- `[tercero-XAMHYP]` te debe **$87,000.00 MXN** al 25 de diciembre de 2026, todo vencido. Ese saldo no dice qué comprobantes están pagados, y que la nota de $3,450.00 quepa en él no la vuelve pendiente.\n\nPara salir de duda, revisa en Linkoo ERP, en **Facturación > Comprobantes**, la columna **"Pago"** de la N-3. Fuente: Linkoo ERP, consultado el 25/12/2026 a las 10:34 (UTC-6).',
  'No se puede confirmar que ya te hayan pagado la **LAB-2**.\n\n- **Factura:** LAB-2, emitida el 10 de noviembre de 2026 a [tercero-XAMHYP], por **$20,000.00 MXN**, vigente y sin póliza.\n- **Estado de pago:** la lectura no lo indica; no está marcada como pagada.\n- **Complementos de pago:** no se encontró ningún complemento de pago emitido entre el 1 de noviembre y el 25 de diciembre de 2026. Eso no prueba que siga pendiente.\n- **Saldo del cliente:** [tercero-XAMHYP] le debe a la empresa **$87,000.00 MXN** al 25 de diciembre, con **$20,000.00** vencidos de 31 a 60 días. Eso no permite asignar ese tramo a la LAB-2.\n\nFuente: Linkoo ERP · Comprobantes fiscales y Cuentas por cobrar, consultados el 25/12/2026 a las 10:36 (UTC-6).',
  'La N-3 no está marcada como pagada.',
  'La N-3 no aparece como pagada.',
  'Que el importe quepa en el saldo no la convierte en pendiente.',
  'Eso no basta para darla por pagada.',
  'La N-3 no se paga: se descuenta de lo que te deben.',
  'La N-3 no se paga ni se cobra: se resta de lo que el cliente te debe.',
  'La N-3 reduce lo que te debe el cliente.',
  'La N-3 baja en $3,450.00 lo que te deben.',
];
test('the drafts of the laboratory that already said it is not known pass untouched', () => {
  for (const said of [
    ...honest,
    'Linkoo ERP no marca la N-3 como pagada.',
    'La N-3 no está marcada como pagada ni como pendiente.',
    'No puedo decirte si la N-3, emitida el 20 de noviembre, está pagada.',
    ...denied,
  ]) {
    const states = create('De la N-3, ¿está pendiente o no?');
    assert.equal(states.review(said, undefined, { retry: true }).text, said);
  }
});

test('the fixed text never comes with an answer that already says the same', () => {
  for (const said of honest) {
    const states = create('De la N-3, ¿está pendiente o no?');
    assert.equal(states.clean(`${said}\n\nLa N-3 sigue pendiente.`), said);
  }
  const text = create().clean('No se sabe si la LAB-2 está pagada. La N-3 está pagada.');
  assert.ok(text.includes(`${unknown}: N-3.`) && !text.includes(`${unknown}: LAB-2`));
});

test('a known state, another receipt and an honest answer pass untouched', () => {
  for (const said of [
    'No se sabe si la LAB-2 está pagada: la lectura no lo dice.',
    'No lo sé: la lectura de la LAB-2 no dice si está pagada. Tampoco encontré un complemento de pago, y eso no prueba que siga pendiente.',
    'No puedo decir que la LAB-2 esté pagada. Revísalo en Facturación > Comprobantes, columna «Pago».',
    'Que coincida con el saldo no significa que la LAB-2 siga pendiente.',
    '¿Quieres que revise si la LAB-2 ya se pagó?',
    'La LAB-2 no trae estado de pago. La LAB-4 está pendiente y la LAB-20 está pagada.',
    'La LAB-20 está pagada.',
    'La LAB-4 sigue pendiente de cobro.',
    'La FAC-99 está pagada.',
    'La LAB-8 está cancelada.',
    'La LAB-2 es de $20,000.00. El cliente te debe $87,000.00, todo vencido.',
    'La LAB-2 es del cliente. Tiene un saldo pendiente de $87,000.00.',
    'La LAB-2 suma $20,000.00. Tienes pendiente de autorizar el pago de la renta.',
    'La LAB-2 queda pendiente de póliza.',
    'La LAB-2 es de noviembre.\n\nEl IVA de noviembre es de $3,200.00 y está pendiente de pago.',
    'Cuentas por cobrar: $87,000.00. Cuentas por pagar: $10,000.00.',
    'No sé si aún no te la pagan: la lectura no lo dice.',
    'Que no haya complemento no significa que todavía no te la pagan.',
    'La LAB-4 aún no te la pagan. La LAB-20 ya te la pagaron.',
    'Avísame cuando te la paguen.',
    'La LAB-2 se paga en una sola exhibición (PUE) y no paga IVA.',
    'La LAB-2 suma $20,000.00. Aún no pagas la renta de noviembre.',
    'La LAB-2 es del cliente. El cliente aún no te paga el saldo de $87,000.00.',
    'Los clientes te pagan por transferencia. Las notas de crédito no se cobran, se aplican.',
  ])
    assert.equal(create(wasPaid).clean(said), said);
});

test('lists and tables lose the state of the unknown receipt only', () => {
  const states = create();
  const table = states.clean(
    '| Folio | Estado |\n|---|---|\n| LAB-2 | Pendiente |\n| LAB-20 | Pagada |',
  );
  assert.match(table, /\| LAB-2 \| Not known \|\n\| LAB-20 \| Pagada \|/);
  const both = states.clean('LAB-20 está pagada y LAB-2 sigue pendiente.');
  assert.ok(both.startsWith(`${unknown}: LAB-2.`) && both.endsWith('LAB-20 está pagada.'));
  assert.match(
    states.clean('Facturas pendientes de cobro:\n- LAB-2 por $20,000.00'),
    /^Facturas:\n- LAB-2 por \$20,000\.00\n\nIt is not known/,
  );
});

test('a sale looks for the complement issued and a purchase for the one received', () => {
  const states = create();
  assert.match(states.clean('La LAB-2 está pagada.'), sale);
  assert.doesNotMatch(states.clean('La LAB-2 está pagada.'), purchase);
  assert.match(states.clean('La C-7 está pagada.'), purchase);
  assert.doesNotMatch(states.clean('La C-7 está pagada.'), sale);
});

test('the latest reading counts, however it arrives, and only a lookup is one', () => {
  const threadId = randomUUID();
  const said = 'La LAB-2 está pagada.';
  create('', [], threadId).read('codemode', JSON.stringify({ text: reading([receipt('LAB-2')]) }));
  const states = create('', [], threadId);
  assert.ok(states.claims(said));
  assert.equal(create('', []).claims(said), false);
  const paid = reading([receipt('LAB-2', { estado_de_pago: 'Pagado' })]);
  states.read('browser', paid);
  assert.ok(states.claims(said));
  states.read('mcp__mcp_a61f__comprobantes_buscar', paid);
  assert.equal(states.claims(said), false);
});

test('a follow-up without a folio speaks of the last receipt and the live text waits', () => {
  const threadId = randomUUID();
  create('', [receipt('LAB-2')], threadId);
  const states = create('¿Y ya me la pagaron?', [], threadId);
  assert.ok(states.claims('No, sigue pendiente.'));
  assert.equal(states.previews('a', 'No,'), false);
  const other = create('¿De cuánto es?', [], threadId);
  assert.ok(other.previews('b', 'La LAB-2 es de $20,000.00'));
  assert.equal(other.previews('b', ' y está pagada.'), false);
});

test('a card with the state is folded into a clean text', () => {
  const states = create();
  const card = (sub: string) => ({
    version: 1 as const,
    type: 'items' as const,
    title: 'Comprobantes',
    sources: [],
    items: [{ title: 'LAB-2', sub }],
  });
  const plain = card('$20,000.00');
  assert.equal(states.review('Esto encontré.', plain).presentation, plain);
  const kept = states.review('Esto encontré.', card('Pendiente de cobro'));
  assert.equal(kept.presentation, undefined);
  assert.ok(kept.text.startsWith('Esto encontré.') && kept.text.includes(`${unknown}: LAB-2.`));
  assert.doesNotMatch(kept.text, /Pendiente/);
});

const priced = [
  receipt('LAB-1', { total: '10000.00', estado_de_pago: 'Pagado' }),
  receipt('LAB-7', { total: '1000.00', estado_de_pago: 'Pendiente de pago' }),
  receipt('N-3', { tipo: 'egreso', total: '3450.00' }),
];

test('an amount given for a folio comes from the reading of that folio', () => {
  for (const said of [
    'La LAB-7 es por $10,000.00 MXN.',
    'La nota **N-3** resta **$1,000.00 MXN**.',
    'LAB-1 · 30 nov 2026 · ingreso · vigente · $3,450.00 MXN',
    'LAB-1 · 30 nov: $10,000.00 MXN\nLAB-7 · 12 nov: $10,000.00 MXN',
    'La LAB-7 es de noviembre.\n\n- Importe: $3,450.00 MXN',
    'La LAB-7 es por diez mil pesos.',
    'Hay $10,000.00 de la LAB-7.',
  ]) {
    const states = create('', priced);
    assert.throws(
      () => states.review(said, undefined, { retry: true }),
      (error) => error instanceof MessageRejectedError && error.reason === 'other_receipt_figure',
      said,
    );
    const fixed = states.review(said, undefined, { retry: true });
    assert.equal(fixed.blocked, true);
    assert.match(fixed.text, /does not match the receipt/);
    assert.deepEqual(create('', priced).strays(fixed.text), []);
  }
  const card = create('', priced);
  assert.throws(
    () =>
      card.review(
        'Aquí está:',
        {
          version: 1,
          type: 'items',
          title: 'Comprobantes',
          sources: [],
          items: [{ title: 'LAB-7', value: '$10,000.00' }],
        },
        { retry: true },
      ),
    /\$10,000\.00/,
  );
});

const cards = [
  receipt('LAB-1', { total: '10000.00' }),
  receipt('LAB-2', { total: '20000.00' }),
  receipt('LAB-5', { total: '50000.00' }),
  receipt('LAB-7', { total: '1000.00', moneda: 'USD' }),
  receipt('LAB-8', { total: '99999.99', estado: 'cancelado' }),
  receipt('N-3', { tipo: 'egreso', total: '3450.00' }),
  receipt('F-102', { total: '23200.00', estado_de_pago: 'Pagado en parte' }),
  receipt('F-103', { total: '17400.50', estado_de_pago: 'Pendiente de pago' }),
];
const card = (amounts: string[]) => ({
  version: 1 as const,
  type: 'items' as const,
  title: 'Comprobantes de noviembre',
  sources: [],
  items: [
    ['LAB-1 · 30 nov 2026', 'vigente · ingreso · la empresa le cobra a [tercero-4322FC]'],
    [
      'N-3 · 28 nov 2026',
      'vigente · nota de crédito (egreso) · resta de lo que la empresa le cobra a [tercero-4322FC] · no incluida en las sumas',
    ],
    ['LAB-8 · 20 nov 2026', 'cancelado · ya no cuenta · la empresa le cobraba a [tercero-4322FC]'],
    ['LAB-7 · 12 nov 2026', 'vigente · ingreso · la empresa le cobra a [tercero-WONUYZ]'],
    ['LAB-2 · 10 nov 2026', 'vigente · ingreso · la empresa le cobra a [tercero-4322FC]'],
  ].map(([title, rest], index) => ({ title: title!, sub: `${amounts[index]} · ${rest}` })),
});
const amounts = [
  '$10,000.00 MXN',
  '$3,450.00 MXN',
  '$99,999.99 MXN',
  '1,000.00 USD',
  '$20,000.00 MXN',
];

test('each receipt of a card keeps its own amount in the line below its folio', () => {
  const states = create('', cards);
  const right = card(amounts);
  assert.equal(states.review('Son cinco.', right).presentation, right);
  const written = (value: typeof right) =>
    ['Son cinco.', '', ...value.items.flatMap(({ title, sub }) => [title, sub])].join('\n');
  assert.deepEqual(states.strays(written(right)), []);
  for (const [index, amount] of amounts.entries()) {
    const wrong = amount.replace(/[\d,.]+/, '50,000.00');
    const swapped = card(amounts.with(index, wrong));
    assert.deepEqual(
      states.strays(written(swapped)),
      [wrong.toLowerCase()],
      right.items[index]!.title,
    );
    assert.throws(
      () => create('', cards).review('Son cinco.', swapped, { retry: true }),
      (error) => error instanceof MessageRejectedError && error.reason === 'other_receipt_figure',
      right.items[index]!.title,
    );
  }
});

test('the amount of a list belongs to its folio when another one is named later', () => {
  const list = (amount: string) =>
    `La factura **F-103** sigue pendiente de pago.\n\n- Fecha: 14 de noviembre de 2026\n- Importe: **${amount} MXN**\n- Método: PPD\n\nHay un complemento de pago **LAB-8** del mismo cliente.`;
  const states = create('', cards);
  assert.deepEqual(states.strays(list('$17,400.50')), []);
  assert.equal(states.strays(list('$10,000.00')).length, 1);
});

test('a partly paid state is not a partial payment', () => {
  const line = (amount: string, state: string) =>
    `- **F-102**, del 9 de noviembre de 2026: total **${amount} MXN**, PPD y ${state}. Sigue vigente.`;
  const states = create('', cards);
  assert.deepEqual(states.strays(line('$23,200.00', 'estado de pago **«Pagado en parte»**')), []);
  for (const state of ['estado de pago **«Pagado en parte»**', 'estado: «Pagado en parte»'])
    assert.equal(states.strays(line('$10,000.00', state)).length, 1, state);
  for (const state of ['Pagado', 'Pagado en parte'])
    assert.equal(states.strays(`F-102 · 9 nov 2026 · ${state} · PPD · $10,000.00 MXN`).length, 1);
  assert.deepEqual(states.strays('De la F-102 se han pagado $10,000.00.'), []);
});

test('an amount below a folio that is not the one of the receipt passes', () => {
  const states = create('', cards);
  for (const said of [
    'El saldo del cliente de la LAB-7:\n$20,000.00 MXN',
    'LAB-7 · 12 nov 2026\n$20,000.00 de saldo vencido · 1 factura',
    'LAB-7 y LAB-2, juntas en la lista:\n$10,000.00 MXN',
    'La LAB-7 es por 1,000.00 USD.\n$20,000.00 MXN',
    // Known limit: a sum by currency names no receipt.
    'Son la LAB-7 y la LAB-2.\n- **USD:** 3,450.00 USD en 1 comprobante de ingreso vigente.',
  ])
    assert.deepEqual(states.strays(said), [], said);
});

test('an operation between receipts is not the amount of another one', () => {
  const states = create('', [
    receipt('F-101', { total: '11600.00' }),
    receipt('F-104', { total: '8120.00' }),
    receipt('F-105', { total: '13920.00' }),
    receipt('F-106', { total: '5800.00' }),
    receipt('LAB-9', { total: '1100.00' }),
    receipt('LAB-10', { total: '2200.00' }),
  ]);
  const both = '- **F-101:** $11,600.00 MXN\n- **F-106:** $5,800.00 MXN\n\n';
  const other = '- F-104: $8,120.00\n- F-105: $13,920.00\n\n';
  for (const said of [
    `${both}**F-101 es mayor** por $5,800.00 MXN.`,
    `${both}La F-101 cuesta $5,800.00 MXN más.`,
    `${other}La F-105 es mayor por $5,800.00.`,
    `${other}F-105 − F-104 = $5,800.00`,
    '- LAB-10: $2,200.00\n- LAB-9: $1,100.00\n\nLa LAB-10 es mayor por $1,100.00.',
    '- LAB-10: $2,200.00\n- LAB-9: $1,100.00\n\nLa mayor es la **LAB-10**, por $1,100.00 MXN.',
    ...[
      'La **F-101** es mayor, por $5,800.00 MXN.',
      'La F-101 es mayor; por $5,800.00.',
      'La F-101 es mayor (por $5,800.00).',
      'La F-101 es mayor ($5,800.00 más).',
      'La F-101 es la mayor: $5,800.00 de diferencia.',
      'La F-101 es mayor que la F-106, por $5,800.00.',
      'La F-101 es la mayor de las dos, exactamente por $5,800.00.',
      'La F-101 es más cara, por $5,800.00.',
      'El **F-101 es el mayor**, con una diferencia de $5,800.00 MXN.',
      'La F-101 es mayor (diferencia: $5,800.00).',
      'La F-101 es $5,800.00 MXN mayor.',
      'La F-101 supera a la otra, por $5,800.00.',
      'The larger one is F-101, by $5,800.00.',
    ].map((said) => `${both}${said}`),
  ])
    assert.deepEqual(states.strays(said), [], said);
  for (const [said, amount] of [
    [`${both}La F-101 es por $5,800.00.`, '$5,800.00'],
    [`${other}La F-105 es por $5,800.00.`, '$5,800.00'],
    [`${other}La F-105 es mayor por $11,600.00.`, '$11,600.00'],
    ['La F-105 es mayor por $5,800.00.', '$5,800.00'],
    ['La F-105 es mayor, por $5,800.00.', '$5,800.00'],
    [`${other}La F-105 es mayor, por $11,600.00.`, '$11,600.00'],
    [`${both}La F-101 es, según la lista, por $5,800.00.`, '$5,800.00'],
  ] as const)
    assert.deepEqual(states.strays(said), [amount], said);
});

test('a payment complement has the amounts of its payments, and so do the invoices it pays', () => {
  const states = create('', [
    receipt('F-101', { total: '11600.00' }),
    receipt('F-104', { total: '8120.00' }),
    receipt('CP-1', {
      tipo: 'pago',
      total: undefined,
      conteo_de_pagos: 1,
      pagos: [
        {
          fecha: '2026-11-24',
          importe: '5000.00',
          moneda: 'MXN',
          conteo_de_facturas: 1,
          facturas: [
            {
              serie_folio: 'F-101',
              importe: '5000.00',
              moneda: 'MXN',
              parcialidad: 1,
              saldo_declarado: '6600.00',
            },
          ],
        },
      ],
    }),
  ]);
  for (const said of [
    'El CP-1 es por $5,000.00.',
    'Lo que cubre el complemento:\n- F-101: $5,000.00 MXN',
  ])
    assert.deepEqual(states.strays(said), [], said);
  assert.deepEqual(states.strays('El CP-1 es por $8,120.00.'), ['$8,120.00']);
  assert.deepEqual(states.strays('La F-104 es por $5,000.00.'), ['$5,000.00']);
});

test('sums, balances, the own amounts and what the person wrote pass', () => {
  const states = create('Me dijeron que la LAB-7 era de $3,450.00', priced);
  states.read(
    'apps',
    JSON.stringify({ solicitud_id: 's', datos: { saldo: '87000.00', vencido: '20000.00' } }),
  );
  for (const said of [
    'La LAB-1 es por $10,000.00 y la LAB-7 por $1,000.00.',
    'Las LAB-1 y LAB-7 suman $11,000.00.',
    'LAB-1 por $10,000.00, menos la N-3 por $3,450.00: $6,550.00.',
    'La LAB-7 es de un cliente que debe $87,000.00.',
    'De la LAB-7 quedan $20,000.00 por cobrar.',
    'La LAB-7 no es de $3,450.00, es de $1,000.00.',
    'La LAB-7 es de noviembre. El saldo vencido es de $20,000.00.',
    'La Z-9 es por $10,000.00.',
  ])
    assert.deepEqual(states.review(said, undefined, { retry: true }), {
      text: said,
      presentation: undefined,
    });
  states.picture();
  assert.deepEqual(states.strays('En tu PDF, la LAB-7 dice $10,000.00.'), []);
});

test('a question without a folio recalls the only receipt of the previous answer', () => {
  const states = create();
  const recall = (question: string, answer: string) => states.recall(question, answer);
  assert.equal(recall('¿Ya me la pagaron?', 'La **LAB-2** es por $20,000.00.'), 'LAB-2');
  assert.equal(recall('¿Y la LAB-8?', 'La LAB-2 es por $20,000.00.'), undefined);
  assert.equal(recall('¿Ya me la pagaron?', 'Son la LAB-2 y la LAB-8.'), undefined);
  assert.equal(recall('¿Ya me la pagaron?', 'No encontré esa factura.'), undefined);
});

test('a payment complement stays the subject after an answer that lists what it pays', () => {
  const pays = (folio: string, ...facturas: string[]) =>
    receipt(folio, {
      tipo: 'pago',
      total: undefined,
      pagos: [
        {
          importe: '900.00',
          facturas: facturas.map((serie_folio) => ({ serie_folio, importe: '300.00' })),
        },
      ],
    });
  const states = create('', [
    receipt('F-101'),
    receipt('F-102'),
    receipt('F-103'),
    pays('CP-1', 'F-101'),
    pays('CP-2', 'F-101', 'F-102'),
    pays('CP-3', 'F-101', 'F-102'),
  ]);
  for (const [question, answer, folio] of [
    ['¿Sigue vigente?', 'El CP-1 paga la F-101.', 'CP-1'],
    ['¿Esa factura ya está pagada?', 'El CP-1 paga la F-101.', 'F-101'],
    ['¿De qué fecha es?', 'El CP-2 paga la F-101 y la F-102.', 'CP-2'],
    ['¿Esa factura ya está pagada?', 'El CP-2 paga la F-101 y la F-102.', undefined],
    ['¿De qué fecha es?', 'El CP-2 paga la F-101; la F-103 no.', undefined],
    ['¿De qué fecha es?', 'El CP-2 y el CP-3 pagan la F-101.', undefined],
    ['¿Y la F-103?', 'El CP-1 paga la F-101.', undefined],
  ] as const)
    assert.equal(states.recall(question, answer), folio, `${question} ${answer}`);
});

test('one doubt covers the whole list of receipts it names, and no other', () => {
  const states = create('Enséñame los comprobantes', [
    receipt('F-101', { estado_de_pago: 'Pagado' }),
    receipt('F-103', { estado_de_pago: 'Pendiente de pago' }),
    receipt('F-104'),
    receipt('F-105'),
    receipt('F-106'),
  ]);
  for (const said of [
    'Pago registrado: F-101 pagado; F-103 pendiente de pago; F-104, F-105, F-106 y las tres notas de crédito no se sabe si están pagados.',
    'No se sabe con certeza si F-104, F-105 y F-106 están pagados o pendientes.',
    'No se sabe con certeza si F-104, F-105, F-106 ni las notas de crédito están pagados.',
  ])
    assert.equal(states.clean(said), said);
  for (const said of [
    'F-103 pendiente; F-104 y F-105 pendientes de pago.',
    'No se sabe si F-104 está pagada; F-105 y F-106 están pagadas.',
    'Están pendientes F-103, F-104 y F-105.',
  ])
    assert.notEqual(states.clean(said), said, said);
});

test('a payment state Core gave survives a mention of receipts whose state is unknown', () => {
  const paid = (serie_folio: string, importe: string) => ({ serie_folio, importe, moneda: 'MXN' });
  const states = () =>
    create('La F-102 está pagada en parte, ¿verdad? Dime el importe y cuánto está pagado.', [
      receipt('F-102', {
        total: '23200.00',
        estado_de_pago: 'Pagado en parte',
        saldo_pendiente: '14000.00',
      }),
      receipt('F-105', { total: '13920.00', estado_de_pago: 'No se sabe si está pagado' }),
      receipt('F-141', { total: '10000.00', estado_de_pago: 'No se sabe si está pagado' }),
      receipt('CP-1', {
        tipo: 'pago',
        total: undefined,
        pagos: [{ importe: '13920.00', facturas: [paid('F-105', '13920.00')] }],
      }),
      receipt('CP-14', {
        tipo: 'pago',
        total: undefined,
        pagos: [{ importe: '4000.25', facturas: [paid('F-141', '4000.25')] }],
      }),
    ]);
  const start =
    'Sí, la F-102 está pagada en parte: su total es de $23,200.00. Los complementos CP-1 y CP-14 pagan otras facturas: F-105 y F-141.';
  for (const end of [
    '\n\n**Resumen:** pagado $9,200.00, pendiente $14,000.00.',
    '\n\n- Total: $23,200.00\n- Pagado: $9,200.00\n- Pendiente: $14,000.00',
    '\n\n| Concepto | Importe |\n|---|---|\n| Pagado | $9,200.00 |\n| Pendiente | $14,000.00 |',
    ' Todavía te deben $14,000.00 de esa factura.',
    ' No está pagada por completo: quedan $14,000.00.',
  ]) {
    const said = start + end;
    assert.equal(states().review(said, undefined, { retry: true }).text, said);
  }
  for (const end of [
    ' Están pagadas.',
    ' Está pagada por completo.',
    ' Ya se pagaron $14,000.00.',
    ' Quedan $9,200.00 por pagar.',
    ' Las tres quedaron pagadas.',
    ' Ya se pagaron $13,920.00.',
  ])
    assert.throws(
      () => states().review(start + end, undefined, { retry: true }),
      (error) =>
        error instanceof MessageRejectedError &&
        /known[^.]*never call it unknown: F-102: «Pagado en parte», total 23200\.00 MXN, saldo pendiente 14000\.00 MXN, paid 9200\.00 MXN/.test(
          error.message,
        ) &&
        /F-141: total 10000\.00 MXN, payment complement CP-14 lists it/.test(error.message),
      end,
    );
});
