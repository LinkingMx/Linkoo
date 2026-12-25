import { t } from '../shared/i18n.ts';
import { presentationText, type Presentation } from '../shared/presentation.ts';

/** What must reach the owner with a figure: which figures call for it, how to tell it is already there, and the text. */
interface Rule {
  figures: number[];
  given: (text: string, said: number[]) => boolean;
  text: string;
}

const maxRules = 60;
const decimal = /^-?\d{1,15}(?:\.\d{1,6})?$/;
const isDecimal = (value: unknown): value is string =>
  typeof value === 'string' && decimal.test(value);
const isCount = (value: unknown): value is number =>
  Number.isSafeInteger(value) && Number(value) > 0;

/** Grouped from the written digits, so no figure goes through a rounding. */
function money(value: string) {
  const [whole, cents = ''] = value.replace('-', '').split('.');
  const exact = cents.replace(/0+$/, '').padEnd(2, '0');
  return `${value.startsWith('-') ? '-' : ''}$${whole!.replace(/\B(?=(?:\d{3})+$)/g, ',')}.${exact}`;
}

const numeral =
  /(?<![\p{L}\d.,])(?:\p{L}{2})?[$€]?\s?-?(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)(?![\d%])(?:\s*(mil(?:es)?|k|thousand|mill[oó]n(?:es)?|million|mdp|m)(?!\p{L}))?(?:\s+(mil)(?!\p{L}))?/giu;

/** Every figure of the answer with how far its rounding reaches: «110 mil» stands for 109,500 to 110,500. */
function* figures(text: string) {
  for (const [, digits, unit = '', more] of text.replace(/[*_`]/g, '').matchAll(numeral)) {
    const scale =
      (/^(?:mil(?:es)?|k|thousand)$/i.test(unit) ? 1e3 : unit ? 1e6 : 1) * (more ? 1e3 : 1);
    const places = digits!.split('.')[1]?.length ?? 0;
    yield {
      value: Number(digits!.replaceAll(',', '')) * scale,
      reach: scale > 1 ? (0.5 * scale) / 10 ** places : 0.999,
      exact: scale === 1,
    };
  }
}

/** Core hands each pair of figures as a flat object, however deep the tool result wraps it. */
function* objects(text: string) {
  let value = text;
  for (let depth = 0; depth < 4; depth++) {
    for (const match of value.matchAll(/\{[^{}]*\}/g)) {
      if (!/"(?:importe_menos_notas_de_credito|total_sin_ellos)"/.test(match[0])) continue;
      try {
        yield {
          item: JSON.parse(match[0]) as Record<string, unknown>,
          after: value.slice(match.index + match[0].length),
        };
      } catch {}
    }
    if (!value.includes('\\"')) return;
    value = value.replace(/\\n/g, ' ').replace(/\\(["\\/])/g, '$1');
  }
}

function invoiced(item: Record<string, unknown>): Rule | undefined {
  const {
    direccion,
    moneda,
    importe: gross,
    importe_de_notas_de_credito: notes,
    conteo_de_notas_de_credito: count,
    importe_menos_notas_de_credito: net,
  } = item;
  if (!isDecimal(gross) || !isDecimal(notes) || !isDecimal(net) || !isCount(count)) return;
  if (typeof moneda !== 'string' || !/^[A-Z]{3}$/.test(moneda)) return;
  if (direccion !== 'emitidos' && direccion !== 'recibidos') return;
  const three = [gross, notes, net].map((value) => Math.abs(Number(value)));
  const values = {
    currency: moneda,
    gross: money(gross),
    notes: money(notes),
    count,
    net: money(net),
  };
  return {
    figures: three,
    given: (_text, said) =>
      three.every((figure) => said.some((value) => Math.abs(value - figure) < 0.005)),
    text:
      direccion === 'emitidos'
        ? t(
            'Invoiced to customers in {currency}, before credit notes: {gross}. Credit notes: {notes} ({count}). After subtracting them: {net}.',
            values,
          )
        : t(
            'Invoiced by suppliers in {currency}, before credit notes: {gross}. Credit notes: {notes} ({count}). After subtracting them: {net}.',
            values,
          ),
  };
}

function incomplete(item: Record<string, unknown>, after: string): Rule | undefined {
  const { direccion, informado, conteo: count, importe: amount, total_sin_ellos: total } = item;
  if (!isDecimal(total) || (direccion !== 'por_cobrar' && direccion !== 'por_pagar')) return;
  const receivable = direccion === 'por_cobrar';
  const reading = after.split(/"(?:avisos|comprobantes_sin_saldo)"/, 1)[0]!;
  const rest = [...reading.matchAll(/"(?:importe|total|vencido)"\s*:\s*"(\d+(?:\.\d+)?)"/g)];
  const figures = [Number(total), ...rest.map(([, value]) => Number(value))].filter(
    (value, index) => value > 0 || !index,
  );
  if (informado === false)
    return {
      figures,
      given: (text) => /incomplet|saldo calculado|calculated balance/i.test(text),
      text: receivable
        ? t(
            'Linkoo ERP did not say whether the total receivable leaves out receipts without a calculated balance: it may be incomplete.',
          )
        : t(
            'Linkoo ERP did not say whether the total payable leaves out receipts without a calculated balance: it may be incomplete.',
          ),
    };
  if (!isDecimal(amount) || !isCount(count)) return;
  const values = { count, amount: money(amount) };
  return {
    figures,
    given: (text, said) =>
      /sald\p{L}* (?:\p{L}+ )?calculad|calculated balance/iu.test(text) &&
      said.some((value) => Math.abs(value - Number(amount)) < 0.005),
    text: receivable
      ? t(
          'The total receivable leaves out receipts without a calculated balance: {count}, issued for {amount} MXN. How much of that is still owed is not known.',
          values,
        )
      : t(
          'The total payable leaves out receipts without a calculated balance: {count}, issued for {amount} MXN. How much of that is still owed is not known.',
          values,
        ),
  };
}

/** Keeps a total from reaching the owner without what Core says it leaves out. */
export function createCoreTotals() {
  const rules = new Map<string, Rule>();

  const missing = (text: string) => {
    if (!rules.size || !text.trim()) return [];
    const said = [...figures(text)];
    const exact = said.filter((figure) => figure.exact).map(({ value }) => value);
    return [...rules.values()].filter(
      (rule) =>
        rule.figures.some((figure) =>
          said.some(({ value, reach }) => Math.abs(value - figure) <= reach),
        ) && !rule.given(text, exact),
    );
  };
  const clean = (text: string, shown = text) => {
    const added = missing(shown).map((rule) => rule.text);
    return added.length ? [text, ...added].filter(Boolean).join('\n\n') : text;
  };

  return {
    read(tool: string, text: string) {
      if (!/^(?:apps|codemode)$|^mcp__/.test(tool)) return;
      for (const { item, after } of objects(text)) {
        const rule = 'total_sin_ellos' in item ? incomplete(item, after) : invoiced(item);
        if (!rule) continue;
        const key = `${rule.text} ${rule.figures.join(' ')}`;
        rules.delete(key);
        rules.set(key, rule);
        if (rules.size > maxRules) rules.delete(rules.keys().next().value!);
      }
    },
    clean: (text: string) => clean(text),
    review(text: string, presentation?: Presentation) {
      const card = presentation ? presentationText(presentation) : '';
      return { text: clean(text, [text, card].filter(Boolean).join('\n\n')), presentation };
    },
  };
}
