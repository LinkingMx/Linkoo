import { takeSpokenAmounts } from './amounts.ts';

const echoes = new Set([
  'ask_user',
  'create_audio',
  'delegate',
  'react_to_message',
  'send_message',
  'share_file',
  'task',
]);
export function isReading(tool: string, params: unknown) {
  if (echoes.has(tool)) return false;
  return !(tool === 'memory' && (params as { action?: unknown })?.action === 'history_search');
}

const number =
  /(?<![\p{L}\d.,])(\d{1,3}(?:\.\d{3})+,\d{1,2}|\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)(?!\d)/gu;
const amount =
  /(?<![\p{L}\d.,/#_-])(?<mark>(?:mxn|usd|eur|mx|us|cad)?\s?[$€]\s?[-−]?|(?:mxn|usd|eur)\s?[-−]?)?(?<digits>\d(?:[\d.,]*\d)?)(?![\d/]|[.,]\d)(?:\s?(?<scale>k|thousand|mm|m(?!\.)|million|mdp|mdd)(?!\p{L}))?(?<unit>\s?(?:mxn|usd|eur|€|m\.?n\.?|(?:de )?(?:pesos?|dolar(?:es)?|euros?|dollars?))(?!\p{L}))?(?!\s?(?:%|por ciento|percent))/gu;
const grouped = /^(?:\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d{1,3}(?:\.\d{3})+,\d{1,2})$/;
const plain = /^(?:\d+(?:\.\d+)?|\d+,\d{1,2})$/;

const cents = (digits: string) =>
  Math.round(
    Number(
      /^\d{1,3}(?:\.\d{3})+,|^\d+,\d{1,2}$/.test(digits)
        ? digits.replaceAll('.', '').replace(',', '.')
        : digits.replaceAll(',', ''),
    ) * 100,
  );

const spelled = 'dos tres cuatro cinco seis siete ocho nueve diez once doce'.split(' ');
const factor = `(\\d{1,4}(?:\\.\\d{1,4})?|${spelled.join('|')})(?![\\p{L}\\d]|[.,/-]\\d|\\s?(?:%|por ciento|percent))`;
const multiplies = new RegExp(
  `(?:[×x]|\\s\\*|(?<!\\p{L})(?:por|times|by))\\s*${factor}|(?<![\\p{L}\\d.,/$-])${factor}\\s*(?:[×x](?!\\p{L})|\\*\\s|(?:veces|times|meses|mensualidades|months)(?!\\p{L}))`,
  'giu',
);
const counted = new RegExp(
  `(?<![\\p{L}\\d.,/#_$€-])${factor}(?!\\s(?:de\\s)?(?:ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic|jan|apr|aug|dec))`,
  'giu',
);
const percentage =
  /(?<![\p{L}\d.,/$-])(\d{1,3}(?:[.,]\d{1,4})?)\s?(?:%|por ciento(?!\p{L})|percent(?!\p{L}))/giu;
/** «Al año» says the twelve without writing it. */
const yearly =
  /(?<!\p{L})(?:anual(?:es|mente|iza\p{L}*)?|al año|(?:doce|12) meses|annual(?:ly|i[sz]ed?)?|(?:per|a) year|twelve months)(?!\p{L})/iu;
const averages =
  /promedi|averag|(?<!\p{L})(?:la media|mean|dividid[oa]|dividiendo|entre \d|cada un[oa]|por (?:factura|comprobante|nota|cliente|mes)|al mes|per (?:invoice|receipt|month|client))(?!\p{L})|÷/iu;
const factors = (text: string, pattern: RegExp) => [
  ...new Set(
    [...text.matchAll(pattern)]
      .map((match) => (match[1] ?? match[2])!.toLowerCase())
      .map((word) => (spelled.includes(word) ? spelled.indexOf(word) + 2 : Number(word)))
      .filter((value) => value > 0 && value !== 1),
  ),
];

const rates = (text: string) => [
  ...new Set(
    [...text.matchAll(percentage)]
      .map(([, digits]) => Number(digits!.replace(',', '.')) / 100)
      .filter((rate) => rate > 0 && rate !== 1),
  ),
];

const isCore = (text: string) => text.includes('solicitud_id');

export interface Said {
  value: number;
  reach: number;
  written: string;
  digits: string;
  at: number;
  currency?: string;
}

export function said(text: string) {
  const { found, rest } = takeSpokenAmounts(text.replace(/[*_`~]/g, ''));
  const all: Said[] = found.map(({ value, step }) => ({
    value: Math.round(value * 100),
    reach: step > 1 ? step * 50 : Number.isInteger(value) ? 99 : 0,
    written: String(value),
    digits: '',
    at: -1,
  }));
  for (const match of rest.matchAll(amount)) {
    const { mark = '', digits = '', scale, unit = '' } = match.groups!;
    if (!mark && !unit && !scale && !grouped.test(digits) && !/^\d{3,}\.\d{2}$/.test(digits))
      continue;
    if (!grouped.test(digits) && !plain.test(digits)) continue;
    if (scale && !mark && !unit && !/^md/.test(scale)) continue;
    const times = !scale ? 1 : /^[kt]/.test(scale) ? 1e3 : 1e6;
    const places = digits.split('.')[1]?.length ?? 0;
    const value = cents(digits);
    all.push({
      value: value * times,
      reach: scale ? (times * 50) / 10 ** places : /[.,]\d{1,2}$/.test(digits) ? 0 : 99,
      written: match[0].trim(),
      digits: digits.replaceAll(',', ''),
      at: match.index,
      currency: /us|dol/.test(mark + unit) ? 'USD' : /€|eur/.test(mark + unit) ? 'EUR' : 'MXN',
    });
  }
  return { all, length: rest.length };
}

export function* numbers(value: unknown) {
  const text = (typeof value === 'string' ? value : (JSON.stringify(value) ?? '')).replace(
    /\\+(?:u[\da-f]{4}|[nrt])/gi,
    ' ',
  );
  const core = isCore(text);
  for (const [, digits] of text.matchAll(number))
    if (!core || /[.,]\d{1,2}$|\.\d+$/.test(digits!)) yield cents(digits!);
  if (!core) for (const { value } of takeSpokenAmounts(text).found) yield Math.round(value * 100);
}

const remembered = new Map<string, Set<number>>();
const maxThreads = 200;
const maxFigures = 20_000;

function memoryOf(threadId: string) {
  const known = remembered.get(threadId) ?? new Set<number>();
  remembered.delete(threadId);
  remembered.set(threadId, known);
  if (remembered.size > maxThreads) remembered.delete(remembered.keys().next().value!);
  return known;
}

export function createReadFigures(threadId: string) {
  const known = memoryOf(threadId);
  /** What this turn read, the only figures whose percentage stands on its own. */
  const fresh = new Set<number>();
  const asked: Said[] = [];
  let wrote = '';
  let pictured = false;

  const learn = (value: unknown, except?: Set<number>) => {
    for (const figure of numbers(value)) if (!except?.has(figure)) known.add(figure);
    for (const old of known) {
      if (known.size <= maxFigures) break;
      known.delete(old);
    }
  };
  const near = ({ value, reach }: Said) => {
    if (known.has(value)) return true;
    if (reach) for (const figure of known) if (Math.abs(figure - value) <= reach) return true;
    return false;
  };
  const unread = (text: string) => {
    if (pictured) return [];
    const { all, length } = said(text);
    const missing = new Set(all.filter((item) => !near(item)));
    if (!missing.size) return [];
    const given = all.filter((item) => !missing.has(item) && item.reach <= 99);
    const termsOf = (visible: Said[], currency?: string) =>
      [...asked, ...visible].filter((item) => (item.currency ?? currency) === (currency ?? 'MXN'));
    const adds = ({ value, reach, currency }: Said) => {
      const terms = termsOf(given, currency);
      const is = (sum: number) => Math.abs(Math.abs(sum) - value) <= reach;
      return terms.some((term, index) => {
        let run = term.value;
        for (const next of terms.slice(index + 1)) {
          run += next.value;
          if (is(run) || is(term.value + next.value) || is(term.value - next.value)) return true;
        }
        return false;
      });
    };
    const left = [...missing].filter((item) => !adds(item));
    if (!left.length) return [];
    const visible = [...given, ...[...missing].filter((item) => !left.includes(item))];
    const words = `${wrote}\n${text}`.replace(/\*\*|[_`~]/g, '');
    const shares = rates(words);
    const year = yearly.test(words);
    const times = [
      ...factors(words, multiplies),
      ...shares.flatMap((rate) => [rate, 1 - rate, 1 + rate]),
      ...(year ? [12] : []),
    ];
    const counts = factors(words, counted).filter(Number.isInteger);
    const bare = text.replace(/[*_`~]/g, '');
    const multiplied = ({ value, reach, currency }: Said) =>
      termsOf(visible, currency).some((term) =>
        times.some((by) => Math.abs(term.value * by - value) <= Math.max(reach, 0.5) + 1e-6),
      );
    const shared = ({ value }: Said) =>
      shares.some((rate) =>
        [rate, 1 - rate].some((part) =>
          [...fresh].some((figure) => Math.abs(figure * part - value) <= 0.5 + 1e-6),
        ),
      );
    const annualized = ({ value, reach }: Said) =>
      year && [...fresh].some((figure) => Math.abs(figure * 12 - value) <= reach);
    const averaged = ({ value, reach, currency, at }: Said) => {
      const near =
        at >= 0 && length === bare.length ? bare.slice(Math.max(0, at - 120), at + 80) : bare;
      if (!averages.test(near)) return false;
      const terms = termsOf(visible, currency);
      const is = (total: number, by: number) =>
        Math.abs(Math.abs(total) / by - value) <= (reach ? 50 : 0.5);
      return terms.some((term, index) => {
        let run = term.value;
        return (
          counts.some((by) => is(term.value, by)) ||
          terms.slice(index + 1).some((next, step) => {
            run += next.value;
            return (
              is(run, step + 2) ||
              counts.some((by) => is(run, by) || (!reach && is(term.value - next.value, by)))
            );
          })
        );
      });
    };
    return left
      .filter((item) => !multiplied(item) && !shared(item) && !annualized(item) && !averaged(item))
      .map((item) => ({ ...item, open: item.at >= 0 && item.at + item.written.length >= length }));
  };

  return {
    learn,
    ask(text: string) {
      learn(text);
      asked.push(...said(text).all);
      wrote += `\n${text}`;
    },
    picture() {
      pictured = true;
    },
    read(tool: string, params: unknown, text: string) {
      if (!isReading(tool, params)) return;
      const own = isCore(text) ? [] : [...numbers(params)].filter((figure) => !known.has(figure));
      learn(text, new Set(own));
      for (const figure of numbers(text)) if (fresh.size < maxFigures) fresh.add(figure);
    },
    unread: (text: string) => [...new Set(unread(text).map(({ written }) => written))],
    clear(draft: string) {
      return unread(draft.replace(/[\s.,]+$/, '')).every(
        ({ open, digits }) =>
          open && [...known].some((figure) => (figure / 100).toFixed(2).startsWith(digits)),
      );
    },
  };
}
