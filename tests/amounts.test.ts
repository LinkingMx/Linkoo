import assert from 'node:assert/strict';
import test from 'node:test';
import { speakAmounts } from '../src/server/amounts.ts';
import { createSpeech } from '../src/server/speech.ts';
import { locale, setLocale } from '../src/shared/i18n.ts';

const spanish = (name: string, run: () => void | Promise<void>) =>
  test(name, async () => {
    const before = locale();
    setLocale('es-MX');
    try {
      await run();
    } finally {
      setLocale(before);
    }
  });

spanish('an amount the model wrote in figures is spoken in words, digit by digit the same', () => {
  for (const [written, spoken] of [
    ['Te deben $8,120.00.', 'Te deben ocho mil ciento veinte pesos.'],
    ['son $8,120.00 MXN en total', 'son ocho mil ciento veinte pesos en total'],
    ['MXN 202,320.50', 'doscientos dos mil trescientos veinte pesos con cincuenta centavos'],
    ['saldo: -$3,450.00', 'saldo: menos tres mil cuatrocientos cincuenta pesos'],
    ['saldo: −$0.01', 'saldo: menos cero pesos con un centavo'],
    ['de $8,000-$9,000', 'de ocho mil pesos-nueve mil pesos'],
    ['$8,120.00 M.N. Vence hoy', 'ocho mil ciento veinte pesos. Vence hoy'],
    ['$110 mil y $1.28 millones', 'ciento diez mil pesos y 1.28 millones de pesos'],
    ['paga 1,500 pesos de luz', 'paga mil quinientos pesos de luz'],
    ['$1,000.00 USD', 'mil dólares estadounidenses'],
    ['$500.00 dólares', 'quinientos dólares'],
    ['€21.10', 'veintiún euros con diez centavos'],
    [
      'Banco (MXN, terminación 1234): $15.00\nOtro: 20.00 USD',
      'Banco (MXN, terminación 1234): quince pesos\nOtro: veinte dólares estadounidenses',
    ],
  ])
    assert.equal(speakAmounts(written!), spoken);
});

spanish('what is not an amount for certain reaches the voice as it was written', () => {
  for (const text of [
    'La F-101 del 25/12/2026, RFC XAXX010101000, 16% y 8 comprobantes',
    'Llama al 55 1234 5678, cuenta terminación 1234 MXN',
    'LAB-500 MXN y N-3,450.00 MXN',
    'Folio 123 MXN 500.00',
    '8 mil 120 pesos y 202 mil 320 pesos con 50 centavos',
    '$202 mil 320, $1 millón 284 mil, $3 mil millones, $110k y $1.2M',
    '$8.120,00, $8.120, $8,120.001, $1,5 y $12,34,567',
    '$1,000.00 CAD, COP $1,000.00 y $1,000.00 dls',
    '$3,3450.00, $3,3450.00 MXN, 3,3450 pesos, $1234,567.00 y $1,00,000.00',
    'En USD:\n$1,000.00',
    'You are owed $8,120.00 and the rest is $500.00.',
  ])
    assert.equal(speakAmounts(text), text);
});

test('without a Spanish interface no amount changes', () => {
  assert.equal(speakAmounts('$8,120.00 MXN'), '$8,120.00 MXN');
});

spanish(
  'every audio goes through the same reading, and a long one never fails because of it',
  async () => {
    const spoken: string[] = [];
    const speech = createSpeech({
      id: 'fixture',
      configured: true,
      async synthesize(text) {
        spoken.push(text);
        return { bytes: Buffer.from('audio'), fileName: 'a.mp3', mimeType: 'audio/mpeg' };
      },
    });
    const long = '$1,284,350.75, '.repeat(273).trim();
    await speech.synthesize('Te deben $8,120.00 MXN.');
    await speech.synthesize(long);
    assert.deepEqual(spoken, ['Te deben ocho mil ciento veinte pesos.', long]);
  },
);
