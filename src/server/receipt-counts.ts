import { MessageRejectedError } from '../ports/agent.ts';
import { t } from '../shared/i18n.ts';
import { presentationText, type Presentation } from '../shared/presentation.ts';
import { jsonObjects } from './json-objects.ts';

type Item = Record<string, unknown>;
interface Traits {
  direccion?: string;
  tipo?: string;
  estado?: string;
  moneda?: string;
}
interface Query {
  total: number;
  months?: Set<string>;
  names: string[];
  receipts: Map<string, Item>;
  /** Receipts in force by direction, kind and currency: what the totals count without the list. */
  sums: Array<Required<Traits> & { count: number }>;
}
interface Claim {
  count: number;
  written: string;
  traits: Traits;
  /** Said as «facturas», which people also say of all the receipts. */
  invoices: boolean;
  /** The words around it add nothing that a lookup did not count: the number has to be one it gave. */
  exact: boolean;
}

const maxQueries = 20;
const isCount = (value: unknown): value is number =>
  Number.isSafeInteger(value) && Number(value) >= 0;
const objects = (value: unknown) =>
  (Array.isArray(value) ? value : []).filter(
    (item): item is Item => Boolean(item) && typeof item === 'object',
  );
const fold = (text: string) =>
  text
    .replace(/[*_`~]/g, '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '');

const spelled =
  'dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve veinte'.split(
    ' ',
  );
const months =
  'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(
    ' ',
  );
const number = `(?<![\\p{L}\\d.,/#$€-])(?<![$€] )(?<count>\\d{1,4}|${spelled.join('|')})(?![\\p{L}\\d%]|[.,/-]\\d| (?:%|por ciento|mil))`;
const noun =
  '(?<noun>comprobantes?|facturas?|cfdis?|notas?(?: de credito)?|complementos?(?: de pagos?)?|recibos? de pago)(?!\\p{L})';
const trait =
  '(?:de )?(?:ingresos?|egresos?|traslados?|vigentes?|cancelad[oa]s?|emitid[oa]s?|recibid[oa]s?|mxn|usd|eur)|de pago|(?:en )?(?:pesos|dolares|euros)|(?:a|de) (?:tus |sus |los )?(?:clientes|proveedores)';
const before = new RegExp(
  `${number} (?:${noun}|(?:de los |de las )?(?<part>(?:${trait})(?!\\p{L})))`,
  'gu',
);
const after = new RegExp(
  `(?<!\\p{L})${noun}(?<label>(?: (?:${trait})(?!\\p{L}))*)(?: ?: ?| ?\\| ?|:? \\(|: (?:\\$ ?)?[\\d.,]+ ?(?:mxn|usd|eur|pesos)? \\()${number}(?! ${noun.replace('?<noun>', '?:')})(?! de (?!ell[oa]s)| (?:${months.join('|')}))`,
  'gu',
);

/** Words that add no condition to a count, so a lookup must have given that very number. */
const neutral = new Set(
  `a al ambas ambos asi aparecen aparece como con conteo consulta consultado consultados consultadas cual cuales cuenta cuento da dan de del despues e el ella ellas ellos emitio emitiste emitimos emitieron emitido emitidos en encontre encuentro entre es esa ese esas esos esta este estas estos estan facturaste facturo hay hubo incluye incluyen incluyendo la las lista listado lo los mas menos mes ano mxn usd nada o para periodo pero por que quedan quedaron queda razon recibio recibiste recibieron recibimos registro resultado segun ser si sin restar descontar contar incluir social solo son su sus suma suman sumando sumas tambien te ti tiene tienes tienen todas todos todo total totales tu tus un una uno unos unas y ya
  comprobante comprobantes factura facturas cfdi cfdis nota notas credito complemento complementos recibo recibos pago fiscales fiscal documento documentos ingreso ingresos egreso egresos traslado traslados vigente vigentes cancelada cancelado canceladas cancelados emitida emitidas recibida recibidas recibido pesos dolares euros mexicanos importe importes neto restadas restados restando quitar
  linkoo erp linking core empresa cliente clientes proveedor proveedores
  the a an and or in of is are was were there receipts invoices issued received total with you have
  ${months.join(' ')} ${spelled.join(' ')}`.split(/\s+/),
);
const narrowing =
  /(?<!\p{L})(?:(?:mas|menos) (?:de|que)(?!\p{L})|(?:con|sin) (?!(?:un |el )?(?:total|importe)|restar|descontar|contar|incluir))/u;
/** Other lookups, or the person, count these; so does an answer that speaks of a part. */
const apart =
  /vencid|(?<!\p{L})saldos?(?!\p{L})|cartera|adeud|(?<!\p{L})deb(?:e|en|es)(?!\p{L})|por (?:cobrar|pagar)|otras? monedas?|poliza/u;
const partial =
  /(?:menos de|al menos|por lo menos|mas de|hasta|casi|cerca de|unas|unos|primer[oa]s|ultim[oa]s|otr[oa]s|siguientes|demas)(?: l[oa]s)? $/u;
const conditions =
  /mayor|menor|mas de|menos de|arriba|abajo|(?<!\p{L})(?:con|sin|entre|hoy|ayer|semana|quincena|dia|dias|primer\p{L}*|ultim\p{L}*|pendient\p{L}*|pagad\p{L}*|cobrad\p{L}*|ppd|pue)(?!\p{L})|\d{1,2} de /u;

const kinds: Array<[RegExp, Traits]> = [
  [/ingreso|factura/, { tipo: 'ingreso' }],
  [/egreso|nota/, { tipo: 'egreso' }],
  [/traslado/, { tipo: 'traslado' }],
  [/complemento|recibos? de pago|^de pago/, { tipo: 'pago' }],
];
const marks: Array<[RegExp, Traits]> = [
  [/vigente/, { estado: 'vigente' }],
  [/cancelad/, { estado: 'cancelado' }],
  [/emitid|cliente/, { direccion: 'emitidos' }],
  [/recibid|proveedor/, { direccion: 'recibidos' }],
  [/mxn|pesos/, { moneda: 'MXN' }],
  [/usd|dolares/, { moneda: 'USD' }],
  [/eur/, { moneda: 'EUR' }],
];
const traitsOf = (words: string, list = [...kinds, ...marks]): Traits =>
  Object.assign({}, ...list.filter(([pattern]) => pattern.test(words)).map(([, value]) => value));

function claimsOf(text: string, names: Set<string>) {
  const claims: Claim[] = [];
  let heading = '';
  for (const line of fold(text).split('\n')) {
    const titled = heading;
    if (line.trim() && !/^\s*(?:[-•|]|\d+[.)] )/.test(line)) heading = '';
    if (line.trim() && !/\d/.test(line)) heading = line;
    for (const sentence of line.split(/(?<=\p{L}{2}[.!?)]|\d[.!?])\s+|;\s/u)) {
      const found = [...sentence.matchAll(before), ...sentence.matchAll(after)].sort(
        (one, two) => one.index - two.index,
      );
      if (!found.length || apart.test(sentence)) continue;
      const plain = (words: string) =>
        !narrowing.test(words) &&
        (words.match(/\p{L}+|\[/gu) ?? []).every((word) => neutral.has(word) || names.has(word));
      const lead = plain(`${titled} ${sentence.slice(0, found[0]!.index)}`);
      let last: Traits | undefined;
      for (const [index, match] of found.entries()) {
        const { count, noun: named, part, label = '' } = match.groups!;
        const inside = part && !named;
        const end = match.index + match[0].length;
        const next = found[index + 1]?.index ?? sentence.length;
        const trail = sentence.slice(end, next);
        // «11 facturas vigentes en pesos»: what follows right away belongs to the number.
        const own =
          new RegExp(`^(?:,? (?:y )?(?:${trait})(?!\\p{L}))+`, 'u').exec(trail)?.[0] ?? '';
        if (inside && !last) continue;
        const said = `${named ?? part} ${label} ${own}`;
        const traits = {
          ...(inside ? last : {}),
          ...traitsOf(named ?? part!, inside ? undefined : kinds),
          ...traitsOf(`${label} ${own}`),
        };
        if (
          named &&
          /^(?:comprobante|cfdi)/.test(named) &&
          !/ingreso|egreso|traslado|pago/.test(said)
        )
          delete traits.tipo;
        if (!inside || !last) last = traits;
        const value = /\d/.test(count!) ? Number(count) : spelled.indexOf(count!) + 2;
        const year = /^(?:19|20)\d\d$/.test(count!);
        if (year || partial.test(sentence.slice(0, match.index))) continue;
        claims.push({
          count: value,
          written: match[0].trim(),
          traits,
          invoices: Boolean(named?.startsWith('factura') && !/ingreso/.test(said)),
          exact:
            lead &&
            plain(trail.slice(own.length)) &&
            found
              .slice(0, index)
              .every((one, at) =>
                plain(sentence.slice(one.index + one[0].length, found[at + 1]!.index)),
              ),
        });
      }
    }
  }
  return claims;
}

const keys = ['direccion', 'tipo', 'estado', 'moneda'] as const;
const matches = (item: Item | Traits, traits: Traits) =>
  keys.every((key) => traits[key] === undefined || (item as Item)[key] === traits[key]);
const complete = ({ total, receipts }: Query) => receipts.size === total;

/** Every count a lookup gives of the receipts with those traits: all of them, or the ones of a group. */
function countsOf(query: Query, traits: Traits, whole = false) {
  const counts = new Set<number>();
  if (complete(query)) {
    const chosen = [...query.receipts.values()].filter((item) => matches(item, traits));
    counts.add(chosen.length);
    if (whole) return counts;
    for (const extra of [
      '',
      'tercero',
      'estado_de_pago',
      'metodo_de_pago',
      'tiene_poliza',
      'fecha',
    ])
      for (let mask = 0; mask < 2 ** keys.length; mask++) {
        const groups = new Map<string, number>();
        for (const item of chosen) {
          const key = [...keys.filter((_, bit) => mask & (2 ** bit)), extra]
            .map((name) => item[name])
            .join('|');
          groups.set(key, (groups.get(key) ?? 0) + 1);
        }
        for (const size of groups.values()) counts.add(size);
      }
    return counts;
  }
  if (!keys.some((key) => traits[key])) counts.add(query.total);
  if (traits.estado === 'cancelado') return;
  const known = query.sums.filter((sum) => matches(sum, traits));
  // Only the ones in force are counted by kind; without that word the cancelled ones may be inside.
  if (!known.length || !traits.tipo || !traits.estado) return;
  for (let mask = 1; mask < 2 ** Math.min(known.length, 8); mask++)
    counts.add(known.reduce((sum, { count }, bit) => sum + (mask & (2 ** bit) ? count : 0), 0));
  return counts;
}

/** The most there can be with those traits. */
function mostOf(queries: Query[], traits: Traits) {
  const listed = new Set(
    queries
      .filter(complete)
      .flatMap(({ receipts }) =>
        [...receipts].filter(([, item]) => matches(item, traits)).map(([id]) => id),
      ),
  );
  return (
    listed.size +
    queries
      .filter((query) => !complete(query))
      .reduce((most, { total, sums }) => {
        const other = traits.tipo
          ? sums
              .filter(({ tipo }) => tipo !== traits.tipo)
              .reduce((sum, { count }) => sum + count, 0)
          : 0;
        return most + Math.max(0, total - other);
      }, 0)
  );
}

function monthsOf(scope: Item) {
  const period = JSON.stringify(scope.periodo ?? '');
  const days = [...period.matchAll(/(\d{4})-(\d\d)(?:-\d\d)?/g)].map(
    ([, year, month]) => Number(year) * 12 + Number(month) - 1,
  );
  if (!days.length) return;
  const read = new Set<string>();
  for (let month = Math.min(...days); month <= Math.max(...days) && read.size < 12; month++)
    read.add(months[month % 12]!);
  return read;
}

/** Keeps «11 facturas» from reaching the owner when the lookups of this turn counted 10. */
export function createReceiptCounts() {
  const queries = new Map<string, Query>();
  const given = new Set<number>();
  /** A stream asks for the same counts with every word. */
  const known = new Map<string, Set<number> | undefined>();
  const drafts = new Map<string, string>();
  const stopped = new Set<string>();
  let narrowed = false;
  let pictured = false;
  let warned = false;

  const learn = (value: unknown): void => {
    if (!value || typeof value !== 'object') return;
    for (const [name, item] of Object.entries(value))
      if (/conteo|cantidad|numero_de/.test(name) && isCount(item)) given.add(item);
  };
  const wrong = (text: string) => {
    if (!queries.size || pictured) return [];
    const read = [...queries.values()];
    const names = new Set(read.flatMap(({ names }) => names));
    const folios = new Set(
      read.flatMap(({ receipts }) =>
        [...receipts.values()]
          .map(({ serie_folio }) => serie_folio)
          .filter((folio) => typeof folio === 'string' && text.includes(folio)),
      ),
    );
    const spoken = fold(text);
    // A month nobody read in this turn: there is nothing to compare it with.
    if (
      read.every((query) => query.months) &&
      months.some(
        (month) =>
          new RegExp(`(?<!\\p{L})${month}(?!\\p{L})`, 'u').test(spoken) &&
          !read.some((query) => query.months!.has(month)),
      )
    )
      return [];
    const claims = claimsOf(text, names);
    // «14 facturas: 11 de ingreso y 3 notas»: said of all the receipts, and told apart right there.
    const split = claims.some(({ traits }) => traits.tipo && traits.tipo !== 'ingreso');
    return claims.filter(({ count, traits, invoices, exact }) => {
      if (given.has(count)) return false;
      const options = [{ of: traits, whole: false }];
      if (split && invoices) options.push({ of: { ...traits, tipo: undefined }, whole: true });
      if (options.every(({ of }) => count > mostOf(read, of))) return true;
      if (!exact || narrowed || !count || count === folios.size) return false;
      return options.every(({ of, whole }) => {
        const counts = read.map((query, index) => {
          const key = JSON.stringify([index, of, whole]);
          if (!known.has(key)) known.set(key, countsOf(query, of, whole));
          return known.get(key);
        });
        if (counts.some((one) => !one)) return false;
        let sums = new Set([0]);
        for (const some of counts.slice(0, 6))
          sums = new Set([
            ...sums,
            ...[...sums].flatMap((sum) => [...some!].map((one) => sum + one)),
          ]);
        return !sums.has(count);
      });
    });
  };
  const summary = () =>
    [...queries.values()]
      .map((query) => {
        const count = (traits: Traits) =>
          [...query.receipts.values()].filter((item) => matches(item, traits)).length;
        if (!complete(query))
          return `${query.total} in all${query.sums.map(({ tipo, direccion, moneda, count }) => `; ${count} de ${tipo} vigentes, ${direccion}, ${moneda}`).join('')}`;
        return `${query.total} in all${['ingreso', 'egreso', 'pago', 'traslado', 'nomina']
          .filter((tipo) => count({ tipo }))
          .map((tipo) => {
            const cancelled = count({ tipo, estado: 'cancelado' });
            return `; ${count({ tipo })} de ${tipo}${cancelled ? ` (${count({ tipo }) - cancelled} vigentes, ${cancelled} cancelado)` : ''}`;
          })
          .join('')}`;
      })
      .join(' | ');

  return {
    /** An image the agent looked at can show receipts that no lookup counted. */
    picture() {
      pictured = true;
    },
    hear(text?: string | null) {
      const asked = fold(text ?? '');
      narrowed ||= conditions.test(asked);
      for (const { count } of claimsOf(asked, new Set())) given.add(count);
      for (const [, count] of asked.matchAll(/(?<!\p{L})l[oa]s (\d{1,4})(?![\d.,])/gu))
        given.add(Number(count));
    },
    read(tool: string, text: string) {
      if (!/^(?:apps|codemode)$|^mcp__/.test(tool) || !text.includes('conteo')) return;
      known.clear();
      const whole = text.includes('solicitud_id');
      for (const item of jsonObjects(text)) {
        // Only a piece of a lookup was printed: its counts are known, but not of what.
        if (!whole) learn(item);
        const { datos, alcance } = item as { datos?: Item; alcance?: Item };
        if (!('solicitud_id' in item) || !datos || typeof datos !== 'object') continue;
        if (!isCount(datos.conteo) || !Array.isArray(datos.sumas_de_ingreso_vigentes)) {
          for (const inner of jsonObjects(JSON.stringify(datos))) learn(inner);
          continue;
        }
        const scope = alcance ?? {};
        const key = JSON.stringify([
          scope.razon_social,
          scope.periodo,
          datos.conteo,
          datos.sumas_de_ingreso_vigentes,
        ]);
        const query = queries.get(key) ?? {
          total: datos.conteo,
          months: monthsOf(scope),
          names: fold(String((scope.razon_social as Item)?.nombre ?? '')).match(/\p{L}+/gu) ?? [],
          receipts: new Map(),
          sums: objects(datos.sumas_de_ingreso_vigentes).flatMap((sum) => {
            const of = {
              direccion: String(sum.direccion),
              moneda: String(sum.moneda),
              estado: 'vigente',
            };
            const notes = sum.conteo_de_notas_de_credito;
            return [
              ...(isCount(sum.conteo) ? [{ ...of, tipo: 'ingreso', count: sum.conteo }] : []),
              ...(isCount(notes) ? [{ ...of, tipo: 'egreso', count: notes }] : []),
            ];
          }),
        };
        for (const receipt of objects(datos.comprobantes))
          query.receipts.set(`${receipt.direccion} ${receipt.id}`, receipt);
        // Two lookups by folio with the same amount look like one: what was listed counts.
        query.total = Math.max(query.total, query.receipts.size);
        if (queries.size < maxQueries || queries.has(key)) queries.set(key, query);
      }
    },
    wrong: (text: string) => wrong(text).map(({ written }) => written),
    previews(streamId: string, chunk: string) {
      const text = (drafts.get(streamId) ?? '') + chunk;
      drafts.set(streamId, text);
      if (stopped.has(streamId)) return false;
      if (!wrong(text).length) return true;
      stopped.add(streamId);
      return false;
    },
    review(
      text: string,
      presentation?: Presentation,
      { retry = false }: { retry?: boolean } = {},
    ): { text: string; presentation?: Presentation; blocked?: boolean } {
      const found = wrong(
        [text, presentation ? presentationText(presentation) : ''].filter(Boolean).join('\n\n'),
      );
      if (!found.length) return { text, presentation };
      if (retry && !warned) {
        warned = true;
        throw new MessageRejectedError(
          'receipt_count',
          `Not sent: the lookups of this turn do not count ${found.map(({ written }) => `«${written}»`).join(', ')}. They count: ${summary()}. Correct the number of receipts, keep the rest of the answer, and do not mention this check.`,
        );
      }
      return {
        text: t(
          'A number of receipts in my answer does not match the ones I read, so I left the answer out rather than give you a wrong count. Should I look them up again?',
        ),
        blocked: true,
      };
    },
  };
}
