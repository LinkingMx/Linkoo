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
export function spokenAmount(value: string, currency: string, name?: string) {
  const [whole = '', decimals = ''] = value.replace('-', '').split('.');
  const amount = Number(whole);
  const label = name ?? named(currency, amount);
  const cents = Number(decimals.slice(0, 2).padEnd(2, '0'));
  if (!locale().startsWith('es') || amount >= 1e12 || /[1-9]/.test(decimals.slice(2)))
    return `${value.replace(/\.0+$/, '')} ${label}`;
  const millions = Math.floor(amount / 1e6);
  const rest = amount % 1e6;
  return [
    value.startsWith('-') && amount + cents ? 'menos' : '',
    millions ? `${thousand(millions)} ${millions === 1 ? 'millón' : 'millones'}` : '',
    rest || !millions ? thousand(rest) || 'cero' : 'de',
    label,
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

const gap = '[ \\t\\u00a0]?';
const scales = 'mil(?:es)?|mill[oó]n(?:es)?|mdp|mdd|[kKmM]';
/** One amount written in figures, with whatever names its currency on either side. */
const written = new RegExp(
  [
    '(?<![\\p{L}\\d$€.,/#_\\\\])(?<sign>(?<![)\\]%])[-−])?',
    `(?:(?<before>MXN|USD|EUR|MX(?=\\$)|US(?=\\$))${gap})?(?:(?<mark>[$€])${gap})?(?<inner>[-−])?`,
    '(?<whole>\\d{1,3}(?:,\\d{3})+|0|[1-9]\\d*)(?:\\.(?<decimals>\\d{2}0{2,}|\\d{1,2}))?',
    `(?:${gap}(?<scale>mil|mill[oó]n(?:es)?)(?!\\p{L}|${gap}\\d))?`,
    `(?:${gap}(?:(?<code>MXN|USD|EUR)(?!${gap}[$€]?\\d)|(?<symbol>€)|(?<national>M\\.${gap}N\\.|MN)`,
    `|(?:de )?(?<word>pesos?(?: mexicanos?)?|d[oó]lar(?:es)?|euros?)(?: (?:MXN|M\\.${gap}N\\.))?))?`,
    `(?![\\p{L}\\d%]|[.,]\\d|/\\d|${gap}%|${gap}\\d{2}/100|${gap}(?:${scales})(?!\\p{L}))`,
  ].join(''),
  'gu',
);
const currencies = new Set(Intl.supportedValuesOf('currency').filter((code) => code !== 'MXN'));
const foreign = (text: string) =>
  /[€£¥]|US\$|(?<!\p{L})(?:d[oó]lar(?:es)?|dll?r?s|euros?|libras? esterlinas?|yen(?:es)?|pesos? (?:argentin|chilen|colombian|cuban|dominican|filipin|uruguay)os?)(?!\p{L})/iu.test(
    text,
  ) ||
  [...text.matchAll(/(?<![\p{L}\d])[A-Z]{3}(?![\p{L}\d]|-\d)/gu)].some(([code]) =>
    currencies.has(code),
  );
const count = (text: string, words: RegExp) => text.match(words)?.length ?? 0;
const english = (text: string) =>
  count(text, /\b(?:the|is|are|you|your|and|of|for|with|to)\b/gi) >
  count(text, /\b(?:el|la|los|las|de|del|que|en|por|con|te|tu|un|una|y|es|son)\b/gi);

/** The text a voice gets: amounts written in figures become words. What is not certain stays as written. */
export function speakAmounts(text: string) {
  if (!locale().startsWith('es') || english(text)) return text;
  const mixed = foreign(text);
  /** Where a text names other currencies, a lone «$» is pesos only if its own line said so before it. */
  const pesos = (at: number) => {
    if (!mixed) return true;
    const start = text.lastIndexOf('\n', at) + 1;
    const [line = ''] = text.slice(start).split('\n', 1);
    return !foreign(line) && /(?<!\p{L})(?:MXN|pesos)(?!\p{L})/u.test(text.slice(start, at));
  };
  return text.replace(written, (match: string, ...args: unknown[]) => {
    const parts = args.at(-1) as Record<string, string | undefined>;
    const at = args.at(-3) as number;
    const { mark, scale, word, whole = '', decimals = '' } = parts;
    const named = [
      parts.before && (parts.before.startsWith('MX') ? 'MXN' : parts.before.replace(/^US$/, 'USD')),
      parts.code,
      parts.national && 'MXN',
      (parts.symbol || mark === '€') && 'EUR',
      word && (/^p/.test(word) ? 'MXN' : /^d/.test(word) ? 'USD' : 'EUR'),
    ].filter((code): code is string => Boolean(code));
    const currency = named[0] ?? (mark && pesos(at) ? 'MXN' : undefined);
    if (!currency || named.some((code) => code !== currency) || (parts.sign && parts.inner))
      return match;
    const digits = whole.replaceAll(',', '');
    if (digits.length > 12) return match;
    if (!mark) {
      const ahead = text.slice(Math.max(0, at - 12), at);
      if (/(?:[-−]|(?<!\p{L})(?:mil|mill[oó]n|millones)\s)$/u.test(ahead)) return match;
      if (parts.before && /\d\s$/.test(ahead)) return match;
      if (digits === whole && !decimals && (whole.length > 3 || (scale && word))) return match;
    }
    const sign = parts.sign || parts.inner ? '-' : '';
    const stop =
      /N\.$/.test(match) && /^\s*(?:$|\n|\s\p{Lu})/u.test(text.slice(at + match.length)) ? '.' : '';
    if (!scale)
      return spokenAmount(`${sign}${digits}${decimals && `.${decimals}`}`, currency, word) + stop;
    const zeros = scale === 'mil' ? '000' : '000000';
    if (!decimals && digits.length <= 6)
      return spokenAmount(`${sign}${digits}${zeros}`, currency, word) + stop;
    return `${sign && 'menos '}${whole}${decimals && `.${decimals}`} ${scale}${scale === 'mil' ? '' : ' de'} ${word ?? spokenCurrency(currency)}${stop}`;
  });
}

const figureNames =
  'mxn|usd|eur|cad|m\\.? ?n\\.?|dls|k|mdp|mdd|mil(?:es)?|millon(?:es)?|pesos?|dolar(?:es)?|euros?';
const attached = [
  new RegExp(
    `(?<!\\p{L})(?:pesos?|dolar(?:es)?|euros?)(?: (?:estadounidense|canadiense|american[oa]|mexican[oa])s?)?(?: (?:con|y) ${number} centavos?)?${end}`,
    'gu',
  ),
  new RegExp(
    `(?:(?<!\\S)(?:[-−]|[a-z]{0,3}[$€]|mxn|usd|eur) )*[-−]?[a-z]{0,3}[$€]?\\d[\\d.,]*(?: (?:de )?(?:${figureNames})(?!\\p{L})| \\d+/100)*`,
    'gu',
  ),
];

/** The words of a text, with every amount kept in one piece, so that a cut never falls inside one. */
export function amountPieces(text: string) {
  const words = text.split(' ');
  const source = plain(text);
  const inside = new Set<number>();
  for (const pattern of [amounts, ...attached])
    for (const match of source.matchAll(pattern)) {
      const start = match.index + (match[0].length - match[0].trimStart().length);
      const first = source.slice(0, start).split(' ').length - 1;
      const extra = match[0].trim().split(' ').length - 1;
      for (let at = first + 1; at <= first + extra; at++) inside.add(at);
      if (words[first - 1]?.toLowerCase() === 'menos') inside.add(first);
    }
  const pieces: string[] = [];
  words.forEach((word, at) => {
    if (inside.has(at)) pieces.push(`${pieces.pop()} ${word}`);
    else pieces.push(word);
  });
  return pieces;
}
