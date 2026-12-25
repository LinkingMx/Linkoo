import { said, type Said } from './read-figures.ts';

export interface ReceiptFigures {
  folio: string;
  names: RegExp;
  figures: Set<number>;
}

const apart = new RegExp(
  `(?<!\\p{L})(?:${[
    'saldos?|sum(?:a|as|an|ado|ados|ada|adas|atoria)|en total|totales|tramos?|acumulad[oa]s?',
    'deb(?:e|en|es|o|ía|ían)|deuda|adeud\\p{L}*|vencid[oa]s?|por (?:cobrar|pagar)|antigüedad',
    'cuentas?|bancos?|pag(?:o|os|ó|ado|ada|aron)|abon\\p{L}*|anticipos?|parcialidad(?:es)?|quedan?|faltan?|pendientes?|cubr\\p{L}*|liquid\\p{L}*',
    'IVA|ISR|IEPS|impuestos?|retenci\\p{L}+|subtotal|base|descuento|ingresos|gastos?|ventas|compras|utilidad',
    'facturas|comprobantes|notas|documentos|otr[oa]s?|demás|rest(?:o|ante|antes)|diferencia|resultado',
    'balance|sum|total of|owes?|overdue|pending|left|remaining|taxe?s?|invoices|receipts|other|others|paid|payments?',
  ].join('|')})(?!\\p{L})`,
  'iu',
);
const described =
  /· ?pagad[oa](?: en parte)?(?= ?·)|estado(?: de pago)?:? ?[*_]*[«“"][^»”"]{1,30}(?:[»”"]|$)|(?:estado|métodos?|forma|complementos?) de pago|no se sabe si está pagad[oa]|(?:pendiente|sin) (?:de )?pago|sigue pendiente|no (?:entra|suma|cuenta)(?: en las sumas)?/giu;
const compares = (text: string) => apart.test(text.replace(described, ''));
const higher =
  'mayor(?:es)?|menor(?:es)?|superior(?:es)?|inferior(?:es)?|más|menos|supera|rebasa|excede|gana|higher|lower|larger|smaller|greater|bigger|more|less|exceeds|beats';
const operation = new RegExp(
  [
    `(?<!\\p{L})(?:(?:${higher}|difieren?|differ)(?: \\p{L}+){0,4} (?:por|en|by)|rest(?:ar|ando|as|amos)|(?:la|una) resta|diferencia|difference|ventaja)(?!\\p{L})`,
    // «es mayor, por $5,800», «es mayor (por $5,800)», «es mayor que la F-106; por $5,800».
    `(?<!\\p{L})(?:${higher})(?!\\p{L})(?:[ ,;:(—–-]+[\\p{L}\\d][\\p{L}\\d-]*){0,7}(?<!(?<!\\p{L})(?:es|son|fue|is|was))[ ,;:(—–-]+(?:por|en|by)(?!\\p{L})`,
    // «es mayor: $5,800», «es mayor ($5,800 más)».
    `(?<!\\p{L})(?:mayor|menor|superior|inferior|higher|lower|larger|smaller)(?: \\p{L}+)? ?[:(][ (]*\\$?\\d`,
    `\\d(?: \\p{L}{3})? (?:más|menos|mayor|menor|superior|inferior|arriba|abajo|more|less|higher|lower|larger|smaller)(?!\\p{L})`,
    String.raw`\.\d\d(?: \p{L}{3})? - \$?\d|[−+=]`,
  ].join('|'),
  'iu',
);
const labelled =
  /(?:(?<!\p{L})(?:importes?|montos?|total|valor|por|es|son|de|cobra(?: a [^:.;]{1,40})?|resta|descuenta|amount|for|is)|[:|·(—-])[\s:$]*$/iu;

export function misplaced(
  sentences: string[],
  receipts: ReceiptFigures[],
  others: { core: Set<number>; elsewhere: Set<number> },
) {
  const found = new Set<string>();
  const ownOf = (folios: string[]) =>
    receipts.filter(({ folio }) => folios.includes(folio)).flatMap(({ figures }) => [...figures]);
  const near = (figures: Iterable<number>, { value, reach }: Said) => {
    for (const figure of figures) if (Math.abs(figure - value) <= reach) return true;
    return false;
  };
  const singles = new Set(receipts.flatMap(({ figures }) => [...figures]));
  let carried: string[] = [];
  let headed = false;
  let listed = false;
  const whole = sentences.join('\n');
  const named = [
    ...new Set(receipts.filter(({ names }) => names.test(whole)).map(({ folio }) => folio)),
  ];
  const lone = named.length === 1 ? named[0] : undefined;
  const written = said(whole).all;
  const parts = receipts
    .filter(({ folio }) => named.includes(folio))
    .flatMap(({ figures }) =>
      [...figures].filter((figure) => written.some((item) => near([figure], item))),
    );
  for (const sentence of sentences) {
    const spans = receipts
      .flatMap(({ folio, names }) =>
        [...sentence.matchAll(new RegExp(names.source, `${names.flags}g`))].map((match) => ({
          folio,
          from: match.index,
          to: match.index + match[0].length,
        })),
      )
      .sort((one, two) => one.from - two.from);
    const { all, length } = said(sentence);
    const given = all.filter(({ value }) => value !== 0);
    const direct = [...new Set(spans.map(({ folio }) => folio))];
    const mine = ownOf(direct.length ? direct : carried);
    const pairs = (terms: number[], item: Said) =>
      terms.some((one, index) =>
        terms.slice(index + 1).some((two) => near([one + two, Math.abs(one - two)], item)),
      );
    const adds = (item: Said) =>
      pairs(
        [...mine, ...given.map(({ value }) => value).filter((value) => value !== item.value)],
        item,
      ) ||
      (operation.test(sentence.replace(/[*_]/g, '')) && pairs(parts, item));
    for (const item of given) {
      if (near(others.elsewhere, item)) continue;
      const placed = item.at >= 0 && length === sentence.length;
      if (!spans.length) {
        if (!placed || carried.length !== 1 || !near(singles, item) || near(mine, item)) continue;
        const lead = sentence.slice(0, item.at);
        const end = item.at + item.written.length;
        const opens =
          headed &&
          /^[\s$:*•-]*$/.test(lead) &&
          !compares(sentence.slice(end, end + 30).split(/[·;)]/)[0]!);
        const priced = listed && /^[\s*•-]*importe:?[\s$:*]*$/iu.test(lead);
        if (
          !opens &&
          !priced &&
          (lone !== carried[0] || !labelled.test(lead) || compares(sentence))
        )
          continue;
        found.add(item.written);
        continue;
      }
      if (!near(others.core, item)) continue;
      let about = direct;
      let between = sentence;
      if (placed) {
        const limits = given.map(({ at }) => at).filter((at) => at < item.at);
        const from = Math.max(-1, ...limits);
        const before = spans.filter((span) => span.to <= item.at);
        const last = before.at(-1);
        const run = before.filter((span) => span.from > from);
        const after = spans.find((span) => span.from > item.at);
        const joined =
          after && !/[;:.]|,\s/.test(sentence.slice(item.at + item.written.length, after.from));
        about = [...(run.length ? run : last ? [last] : []), ...(joined ? [after] : [])].map(
          ({ folio }) => folio,
        );
        if (!about.length) continue;
        const end = item.at + item.written.length;
        between =
          sentence.slice(last?.to ?? 0, end) + sentence.slice(end, end + 30).split(/[·;)]/)[0];
      }
      if (near(ownOf(about), item) || compares(between) || adds(item)) continue;
      found.add(item.written);
    }
    if (direct.length) carried = direct;
    listed = !given.length && (direct.length ? direct.length === 1 : listed);
    headed = listed && direct.length === 1 && !compares(sentence);
  }
  return [...found];
}
