import assert from 'node:assert/strict';
import test from 'node:test';
import { englishNotes } from '../src/server/card-language.ts';
import type { Presentation } from '../src/shared/presentation.ts';

const answer = 'Estas son las facturas de la empresa que están vigentes.';
const card = (caption: string, title = 'Facturas de noviembre') =>
  ({
    version: 1,
    type: 'facts',
    title,
    caption,
    sources: [],
    items: [{ label: 'Total de las facturas', value: '$23,200.00' }],
  }) as Presentation;

test('an English footnote is found only inside a Spanish answer', () => {
  const english =
    'Sums are for vigente ingreso receipts only. Consulted in Linkoo ERP on 25/12/2026 at 19:07 (UTC-6).';
  assert.deepEqual(englishNotes(answer, card(english)), ['caption']);
  assert.deepEqual(
    englishNotes('These are the invoices of the company.', card(english, 'Invoices for November')),
    [],
  );
  for (const caption of [
    'Las sumas son solo de comprobantes de ingreso vigentes. Consultado en Linkoo ERP el 25/12/2026 a las 19:07 (UTC-6).',
    'Cliente: The Bank of New York Mellon.',
    'Linkoo ERP · 25/12/2026 19:07 (UTC-6)',
  ])
    assert.deepEqual(englishNotes(answer, card(caption)), [], caption);
});
