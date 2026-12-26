import { presentationText, type Presentation } from '../shared/presentation.ts';
import { logFailure } from '../ports/failure-log.ts';
import { jsonObjects } from './json-objects.ts';

type Item = Record<string, unknown>;
interface Cited {
  about: string;
  /** Written in the answer, this is the source already told. */
  told: string[];
  figures: Set<string>;
  counts: Set<string>;
}
interface Law {
  law: string;
  article: string;
  reform: string;
  about: string;
}
interface Totals {
  name: string;
  company: string;
  period: string;
  sums: Record<string, string>;
}

const maxKept = 40;
const list = (value: unknown) => (Array.isArray(value) ? value : []) as unknown[];
const word = (value: unknown) => (typeof value === 'string' ? value : '');
const day = (value: unknown) => word(value).replace(/^(\d{4})-(\d\d)-(\d\d).*$/s, '$3/$2/$1');
const hour = (value: unknown) => /T(\d\d:\d\d)/.exec(word(value))?.[1] ?? '';
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[*`\\]/g, '')
    .replaceAll('_', ' ')
    .toLowerCase();
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const amount = /^-?\d+\.\d\d$/;
const cents = (text: string) => Math.round(Number(text) * 100);
const zero = (text: string) => !/[1-9]/.test(text);
/** Every figure written, without its sign or its commas: «$1,740.00» is «1740.00». */
const written = (text: string) =>
  new Set(
    [...text.matchAll(/(?<![\p{L}\d.,/:-])\d[\d,]*(?:\.\d+)?(?![\d/:])/gu)].map(([digits]) =>
      digits.replaceAll(',', ''),
    ),
  );

const closed: Record<string, string[]> = {
  tema: [
    'ventas_e_ingresos',
    'compras_y_gastos',
    'cuentas_por_cobrar',
    'cuentas_por_pagar',
    'bancos_y_flujo',
    'impuestos',
    'nomina',
    'imss_e_infonavit',
    'polizas_y_cuentas',
    'comprobantes',
    'cierre_y_auditoria',
    'activos_fijos',
    'inventario_y_productos',
    'presupuesto_y_proyeccion',
    'otro',
  ],
  medida: [
    'importe',
    'saldo',
    'conteo',
    'porcentaje_o_razon',
    'promedio',
    'comparacion_o_tendencia',
    'quien_o_que_mas',
    'lista_o_detalle',
    'fecha_o_plazo',
    'estado',
    'otra',
  ],
  tipo_de_periodo: ['mes', 'varios_meses', 'hoy_u_otro', 'sin_periodo'],
};

/**
 * Counting that no report answers a question takes three words of closed lists and nothing else,
 * so nothing of the owner can leave with it and no one is asked to confirm it.
 */
export function countsMissingReport(action: string, args: unknown) {
  if (action !== 'CONNECTED_MCP_CALL') return false;
  const { tool, input: asked } = (args ?? {}) as { tool?: unknown; input?: unknown };
  if (tool !== 'reporte_faltante_anotar' || !asked || typeof asked !== 'object') return false;
  const names = Object.keys(asked);
  return (
    names.length === Object.keys(closed).length &&
    names.every((name) => closed[name]?.includes((asked as Item)[name] as string))
  );
}

/** What a lookup of its own and a saved report both state, so that one can check the other. */
const pairs: Record<string, { own: string; columns: Record<string, string>; total: string }> = {
  balanza_por_cuenta: {
    own: 'la balanza de comprobación',
    columns: { cargos: 'cargos', abonos: 'abonos' },
    total: 'cuenta',
  },
  cartera_por_cobrar_antiguedad: {
    own: 'la consulta de cuentas por cobrar',
    columns: { saldo_pendiente: 'saldo pendiente' },
    total: 'tercero',
  },
  cartera_por_pagar_antiguedad: {
    own: 'la consulta de cuentas por pagar',
    columns: { saldo_pendiente: 'saldo pendiente' },
    total: 'tercero',
  },
};

/**
 * The saved reports and the legal library of Linkoo ERP are cited by code, with their period and
 * the moment they were read. When a report and the lookup of its own that answers the same do not
 * agree, neither figure is given.
 */
export function createReportSources({ compare = true }: { compare?: boolean } = {}) {
  const reports = new Map<string, Cited>();
  const laws = new Map<string, Law>();
  const notes = new Map<string, Cited>();
  const saved = new Map<string, Totals>();
  const own = new Map<string, Totals>();
  const drafts = new Map<string, string>();
  const stopped = new Set<string>();
  const logged = new Set<string>();
  let ownReadings = 0;

  const keep = <Value>(known: Map<string, Value>, key: string, value: Value) => {
    if (known.size < maxKept || known.has(key)) known.set(key, value);
  };
  const consulted = (scope: Item) =>
    `${day(scope.consultado_en)} ${hour(scope.consultado_en)}`.trim();
  const company = (scope: Item) => (scope.razon_social ?? {}) as Item;
  const span = (scope: Item) => {
    const { desde, hasta } = (scope.periodo ?? {}) as Item;
    return desde === hasta ? `al ${day(hasta)}` : `${day(desde)} a ${day(hasta)}`;
  };

  const readReport = (data: Item, scope: Item) => {
    const name = word(data.reporte);
    const columns = list(data.columnas).map(word);
    const rows = [...list(data.totales), ...list(data.renglones)].map(list);
    const key = JSON.stringify([name, company(scope).id, scope.periodo]);
    const known = reports.get(key);
    const cells = rows.flat().map((cell) => String(cell ?? '').replace(/^-/, ''));
    keep(reports, key, {
      about: `reporte \`${name}\`, ${word(company(scope).nombre)}, ${span(scope)}, consultado ${consulted(scope)}`,
      told: [name],
      figures: new Set([
        ...(known?.figures ?? []),
        ...cells.filter((cell) => /^\d+\.\d+$/.test(cell) && !zero(cell)),
      ]),
      counts: new Set([
        ...(known?.counts ?? []),
        ...cells.filter((cell) => /^\d+$/.test(cell) && !zero(cell)),
      ]),
    });
    const pair = pairs[name];
    const total = pair && rows.find((row) => row[columns.indexOf(pair.total)] === 'TOTAL');
    if (!total) return;
    const sums = Object.fromEntries(
      Object.entries(pair.columns).map(([column, said]) => [
        said,
        word(total[columns.indexOf(column)]),
      ]),
    );
    keep(saved, keyOf(name, scope), {
      name,
      company: word(company(scope).nombre),
      period: span(scope),
      sums,
    });
  };
  /** Balances are of one day, whatever day the period of the lookup starts. */
  const keyOf = (name: string, scope: Item) => {
    const { desde, hasta } = (scope.periodo ?? {}) as Item;
    return JSON.stringify([
      name,
      company(scope).id,
      name.startsWith('cartera_') ? hasta : [desde, hasta],
    ]);
  };
  const readOwn = (data: Item, scope: Item, asked: string) => {
    // What a lookup says it leaves out would look like a disagreement.
    if (list(data.avisos).some((notice) => /no incluye|incomplet/i.test(word(notice)))) return;
    const { cargos, abonos } = (data.totales ?? {}) as Item;
    const found: [string, Record<string, unknown>] | undefined =
      Array.isArray(data.cuentas) && !/incluir_cierre_anual\W+(?:true|!0)/.test(asked)
        ? ['balanza_por_cuenta', { cargos, abonos }]
        : 'quien_debe' in data && !('tercero' in data)
          ? [
              data.direccion === 'por_cobrar'
                ? 'cartera_por_cobrar_antiguedad'
                : 'cartera_por_pagar_antiguedad',
              { 'saldo pendiente': data.total },
            ]
          : undefined;
    if (!found || !Object.values(found[1]).every((sum) => amount.test(word(sum)))) return;
    keep(own, keyOf(found[0], scope), {
      name: found[0],
      company: word(company(scope).nombre),
      period: span(scope),
      sums: found[1] as Record<string, string>,
    });
  };

  /** Each pair of totals more than one cent apart. */
  const differences = () =>
    compare
      ? [...saved].flatMap(([key, report]) => {
          const lookup = own.get(key);
          if (!lookup) return [];
          const apart = Object.entries(report.sums).filter(
            ([name, sum]) =>
              amount.test(sum) &&
              lookup.sums[name] !== undefined &&
              Math.abs(cents(sum) - cents(lookup.sums[name])) > 1,
          );
          if (!apart.length) return [];
          if (!logged.has(key)) {
            logged.add(key);
            logFailure('report_sources_differ', { name: report.name, code: apart.length });
          }
          return [
            {
              ...report,
              names: apart.map(([name]) => name),
              figures: apart.flatMap(([name, sum]) =>
                [sum, lookup.sums[name]!].map((value) => value.replace(/^-/, '')),
              ),
            },
          ];
        })
      : [];
  const disputed = (text: string) => {
    if (!saved.size || !own.size) return [];
    const found = [...written(text)].map((digits) =>
      digits.includes('.') ? Number(digits).toFixed(2) : `${digits}.00`,
    );
    return differences().filter(({ figures }) => figures.some((figure) => found.includes(figure)));
  };
  const refusal = (found: ReturnType<typeof differences>) =>
    [
      'Dos fuentes de Linkoo ERP no coinciden; no doy la cifra hasta que se revise.',
      ...found.map(
        ({ name, names, company, period }) =>
          `- ${names.join(' y ')}: el reporte \`${name}\` y ${pairs[name]!.own} dan importes distintos para ${company}, ${period}.`,
      ),
    ].join('\n');

  const sourceLine = (text: string) => {
    const said = plain(text);
    const figures = written(text);
    const lines: string[] = [];
    for (const { about, told, figures: known, counts } of reports.values()) {
      const uses =
        [...known].some(
          (figure) => figures.has(figure) || figures.has(figure.replace(/\.0+$|(?<=\.\d)0$/, '')),
        ) ||
        // A small whole number says nothing about where it comes from when more than one source was read.
        (reports.size === 1 && !ownReadings && [...counts].some((count) => figures.has(count)));
      if (uses && !(told.every((name) => said.includes(plain(name))) && said.includes('consultad')))
        lines.push(about);
    }
    const cited = [...laws.values()].filter(({ article }) =>
      new RegExp(
        `(?<!\\p{L})art(?:iculos?|s?\\.) ?(?:\\d[\\w-]*(?:, | y ))*${escaped(plain(article))}(?![\\w]|-\\w)`,
        'u',
      ).test(said),
    );
    for (const { law, article, reform, about } of cited) {
      const sameArticle = cited.filter((other) => other.article === article).length > 1;
      if (sameArticle && !said.includes(plain(law))) continue;
      if (!(said.includes('biblioteca legal') && (!reform || said.includes(plain(reform)))))
        lines.push(about);
    }
    // An open note has no article to look for: it is told when nothing else can be the source.
    if (!lines.length && !cited.length && !reports.size && !ownReadings)
      for (const { about } of notes.values())
        if (!said.includes('biblioteca legal')) lines.push(about);
    if (!lines.length) return '';
    return `${lines.length === 1 ? 'Fuente' : 'Fuentes'}: ${lines.join('; ')}.`;
  };

  return {
    read(tool: string, params: unknown, text: string) {
      if (!/^(?:apps|codemode)$|^mcp__/.test(tool) || !text.includes('solicitud_id')) return;
      const asked = JSON.stringify(params) ?? '';
      for (const item of jsonObjects(text)) {
        const { datos, alcance, estado } = item as {
          datos?: Item;
          alcance?: Item;
          estado?: unknown;
        };
        if (!('solicitud_id' in item) || estado !== 'ok' || !datos || !alcance) continue;
        if (typeof datos !== 'object' || typeof alcance !== 'object') continue;
        const from = word(alcance.fuente);
        if (/· Reporte /.test(from) && word(datos.reporte)) readReport(datos, alcance);
        else if (/· Biblioteca legal$/.test(from)) {
          const { tipo, ley, articulo, nota } = datos;
          const reform = word(datos.ultima_reforma);
          const at = `biblioteca legal de Linkoo ERP, consultada ${consulted(alcance)}`;
          if (tipo === 'ley' && word(ley) && word(articulo))
            keep(laws, `${ley} ${articulo}`, {
              law: word(ley),
              article: word(articulo),
              reform,
              about: `${ley}, artículo ${articulo}${reform ? `, última reforma ${reform}` : ''}, ${at}`,
            });
          else if (tipo === 'nota' && word(nota)) {
            const state = word(datos.estado_de_la_nota);
            keep(notes, word(nota), {
              about: `nota «${word(datos.titulo)}»${state ? ` (${state})` : ''}, ${at}`,
              told: [],
              figures: new Set<string>(),
              counts: new Set<string>(),
            });
          }
        } else if (alcance.periodo) {
          ownReadings++;
          readOwn(datos, alcance, asked);
        }
      }
    },
    /** The two figures that do not agree, for what cannot be written again, such as a voice note. */
    disputes: (text: string) => disputed(text).length > 0,
    clean(text: string) {
      const found = disputed(text);
      return found.length ? refusal(found) : text;
    },
    /** A figure in dispute is not shown while it is written. */
    previews(streamId: string, chunk: string) {
      const text = (drafts.get(streamId) ?? '') + chunk;
      drafts.set(streamId, text);
      if (stopped.has(streamId)) return false;
      if (!disputed(text).length) return true;
      stopped.add(streamId);
      return false;
    },
    review(
      text: string,
      presentation?: Presentation,
    ): { text: string; presentation?: Presentation; blocked?: boolean } {
      const whole = [text, presentation && presentationText(presentation)]
        .filter(Boolean)
        .join('\n');
      const found = disputed(whole);
      if (found.length) return { text: refusal(found), blocked: true };
      const line = sourceLine(whole);
      return { text: line ? [text, line].filter(Boolean).join('\n\n') : text, presentation };
    },
  };
}
