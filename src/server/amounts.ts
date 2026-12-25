import { locale } from '../shared/i18n.ts';

const units = [
  ...['', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez'],
  ...['once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho'],
  ...['diecinueve', 'veinte', 'veintiún', 'veintidós', 'veintitrés', 'veinticuatro'],
  ...['veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'],
];
const tens = ['treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const hundreds = [
  ...['ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos'],
  ...['setecientos', 'ochocientos', 'novecientos'],
];

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function hundred(value: number) {
  if (value === 100) return 'cien';
  const rest = value % 100;
  const low =
    rest < 30
      ? units[rest]
      : [tens[Math.floor(rest / 10) - 3], units[rest % 10]].filter(Boolean).join(' y ');
  return [hundreds[Math.floor(value / 100) - 1], low].filter(Boolean).join(' ');
}

function thousand(value: number) {
  const top = Math.floor(value / 1000);
  return [top > 1 ? hundred(top) : '', top ? 'mil' : '', hundred(value % 1000)]
    .filter(Boolean)
    .join(' ');
}

const named = (currency: string, value: number) =>
  currency === 'MXN'
    ? value === 1
      ? 'peso'
      : 'pesos'
    : (new Intl.NumberFormat(locale(), { style: 'currency', currency, currencyDisplay: 'name' })
        .formatToParts(value)
        .find(({ type }) => type === 'currency')?.value ?? currency);

export const spokenCurrency = (currency: string) => named(currency, 2);

/** An amount the way a voice reads it well: «ocho mil ciento veinte pesos». Written digits say «dólar ocho, ciento veinte». */
export function spokenAmount(value: string, currency: string) {
  const [whole = '', decimals = ''] = value.replace('-', '').split('.');
  const amount = Number(whole);
  const cents = Number(decimals.slice(0, 2).padEnd(2, '0'));
  if (!locale().startsWith('es') || amount >= 1e12 || /[1-9]/.test(decimals.slice(2)))
    return `${value.replace(/\.0+$/, '')} ${named(currency, amount)}`;
  const millions = Math.floor(amount / 1e6);
  const rest = amount % 1e6;
  return [
    value.startsWith('-') && amount + cents ? 'menos' : '',
    millions ? `${thousand(millions)} ${millions === 1 ? 'millón' : 'millones'}` : '',
    rest || !millions ? thousand(rest) || 'cero' : 'de',
    named(currency, amount),
    cents ? `con ${hundred(cents)} ${cents === 1 ? 'centavo' : 'centavos'}` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

const values = new Map<string, number>([
  ['cero', 0],
  ['uno', 1],
  ['una', 1],
  ['veintiuno', 21],
  ['veintiuna', 21],
  ['cien', 100],
  ...units.map((name, index): [string, number] => [plain(name), index]).slice(1),
  ...tens.map((name, index): [string, number] => [name, (index + 3) * 10]),
  ...hundreds.map((name, index): [string, number] => [name, (index + 1) * 100]),
]);
const names = (from: number, to: number) =>
  [...values].flatMap(([name, value]) => (value >= from && value <= to ? name : [])).join('|');
const end = '(?![\\p{L}\\d])';
const low = `(?:(?:${tens.join('|')})(?:\\s+y\\s+(?:${names(1, 9)}))?|(?:${names(0, 29)}))${end}`;
const word = `(?:(?:cien|${hundreds.join('|')})(?:\\s+${low})?${end}|${low})`;
const digits = '\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?';
const number = `(?:${word}|(?:${digits})(?![\\d%]|[.,]\\d))`;
const group = (name: string) =>
  `(?:(?:(?<${name}Top>${number})\\s*)?(?<${name}Mil>mil)${end}(?:\\s+(?<${name}Rest>${number}))?|(?<${name}Only>${number}))`;
const amounts = new RegExp(
  `(?<![\\p{L}\\d.,])(?:${group('m')}\\s*(?<million>millon(?:es)?)${end}(?:\\s+${group('u')})?|${group('n')})(?:\\s+(?:de\\s+)?(?<currency>pesos?|dolar(?:es)?|euros?|mxn|usd)${end}(?:\\s+(?:con|y)\\s+(?<cents>${number})\\s*(?:centavos?|/100))?)?`,
  'gu',
);

const read = (text = '') =>
  /^\d/.test(text)
    ? Number(text.replaceAll(',', ''))
    : text.split(/\s+(?:y\s+)?/).reduce((sum, name) => sum + (values.get(name) ?? 0), 0);

/** Takes the amounts said in Spanish out of a text, with the size of the last thing each one names. */
export function takeSpokenAmounts(text: string) {
  const found: { value: number; step: number }[] = [];
  const rest = plain(text).replace(amounts, (match, ...groups) => {
    const parts = groups.at(-1) as Record<string, string | undefined>;
    const { million, currency, cents } = parts;
    const thousands = parts.uMil ?? parts.nMil;
    const written = /\d/.test(match);
    if (!(million || thousands || cents || (!written && currency))) return match;
    if (!written && !currency && !/\s/.test(match.trim())) return match;
    const total = (name: string) =>
      (parts[`${name}Mil`] ? (parts[`${name}Top`] ? read(parts[`${name}Top`]) : 1) * 1000 : 0) +
      read(parts[`${name}Rest`] ?? parts[`${name}Only`]);
    const tail = million ? 'u' : 'n';
    const last = parts[`${tail}Rest`] ?? parts[`${tail}Only`];
    const scaled = last
      ? undefined
      : thousands
        ? { step: 1e3, said: parts[`${tail}Top`] }
        : { step: 1e6, said: parts.mRest ?? parts.mOnly };
    const places = scaled?.said?.split('.')[1]?.length ?? 0;
    found.push({
      value: (million ? total('m') * 1e6 : 0) + total(tail) + (cents ? read(cents) / 100 : 0),
      step: scaled && !cents ? scaled.step / 10 ** places : 1,
    });
    return ' ; ';
  });
  return { found, rest };
}
