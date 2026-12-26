import assert from 'node:assert/strict';
import test from 'node:test';
import { countsMissingReport, createReportSources } from '../src/server/report-sources.ts';
import type { Presentation } from '../src/shared/presentation.ts';

type Extra = { company?: [number, string]; month?: string; datos?: Record<string, unknown> };
const answer = (fuente: string, datos: unknown, { company, month = '2026-11' }: Extra = {}) => {
  const [id, nombre] = company ?? [13, 'Empresa A de laboratorio'];
  return `Lo leído.\n${JSON.stringify({
    solicitud_id: 's-1',
    estado: 'ok',
    alcance: {
      razon_social: { id, nombre },
      periodo: { desde: `${month}-01`, hasta: `${month}-30` },
      unidad: 'pesos',
      moneda: 'MXN',
      fuente,
      detalle: 'renglones',
      consultado_en: '2026-12-26T10:05:00-06:00',
    },
    datos,
  })}`;
};
const report = (cargos: string, extra: Extra = {}) =>
  answer(
    'Linkoo ERP · Reporte balanza_por_cuenta',
    {
      reporte: 'balanza_por_cuenta',
      unidad: 'pesos',
      conteo: 1,
      columnas: ['cuenta', 'nombre', 'cargos', 'abonos'],
      totales: [['TOTAL', 'Total de cargos y abonos del mes', cargos, cargos]],
      renglones: [['102-01', 'Bancos', '1160.00', '0.00']],
      pagina: 1,
      hay_mas: false,
      avisos: [],
    },
    extra,
  );
const trial = (cargos: string, extra: Extra = {}) =>
  answer(
    'Linkoo ERP · Balanza de comprobación',
    { cuentas: [], totales: { cargos, abonos: cargos }, cuadra: true, avisos: [], ...extra.datos },
    extra,
  );
const aging = (total: string, avisos: string[] = [], datos = {}) =>
  answer('Linkoo ERP · Cuentas por cobrar', {
    direccion: 'por_cobrar',
    corte: '2026-11-30',
    quien_debe: 'Los clientes le deben a la empresa',
    total,
    avisos,
    ...datos,
  });
const agingReport = (total: string) =>
  answer('Linkoo ERP · Reporte cartera_por_cobrar_antiguedad', {
    reporte: 'cartera_por_cobrar_antiguedad',
    columnas: ['saldo_al', 'tercero', 'facturas', 'saldo_pendiente'],
    totales: [['2026-11-30', 'TOTAL', '3', total]],
    renglones: [],
    avisos: [],
  });
const article = (ley: string, articulo: string, reforma = '13-11-2026') =>
  answer('Linkoo ERP · Biblioteca legal', {
    tipo: 'ley',
    ley,
    articulo,
    ultima_reforma: reforma,
    texto: 'Texto sintético de 1740.00 pesos.',
    secciones: 1,
  });
const create = (readings: string[], options?: { compare?: boolean }, params: unknown = {}) => {
  const sources = createReportSources(options);
  for (const reading of readings) sources.read('codemode', params, reading);
  return sources;
};
const said = (text: string, readings: string[], options?: { compare?: boolean }) =>
  create(readings, options).review(text);
const cited =
  'Fuente: reporte `balanza_por_cuenta`, Empresa A de laboratorio, 01/11/2026 a 30/11/2026, consultado 26/12/2026 10:05.';

test('a figure of a saved report carries its source, written once by code', () => {
  const { text } = said('Los cargos sumaron **$1,740.00**.', [report('1740.00')]);
  assert.equal(text, `Los cargos sumaron **$1,740.00**.\n\n${cited}`);
  assert.equal(said(text, [report('1740.00')]).text, text);
  assert.match(said('Bancos tuvo $1,160.00.', [report('1740.00')]).text, /Fuente: reporte/);
});

test('a card takes the source in its message', () => {
  const presentation = {
    type: 'facts',
    title: 'Balanza',
    sources: [],
    stats: [{ label: 'Cargos', value: '$1,740.00' }],
  } as unknown as Presentation;
  const reviewed = create([report('1740.00')]).review('', presentation);
  assert.equal(reviewed.text, cited);
  assert.equal(reviewed.presentation, presentation);
});

test('nothing is cited for what the report does not say', () => {
  for (const text of [
    'Hola.',
    'Son $99.00.',
    'No hubo movimientos: $0.00.',
    'El 30/11/2026 cerró.',
  ])
    assert.equal(said(text, [report('1740.00')]).text, text);
  assert.equal(said('Son $1,740.00.', [trial('1740.00')]).text, 'Son $1,740.00.');
});

test('a small count is cited only when a single report was read', () => {
  const text = 'Hay 3 facturas pendientes.';
  assert.match(said(text, [agingReport('500.00')]).text, /cartera_por_cobrar_antiguedad/);
  assert.equal(said(text, [agingReport('500.00'), trial('1.00')]).text, text);
});

test('two sources more than a cent apart give no figure', () => {
  const { text, blocked, presentation } = said('Los cargos sumaron $1,740.00.', [
    trial('1740.02'),
    report('1740.00'),
  ]);
  assert.equal(blocked, true);
  assert.equal(presentation, undefined);
  assert.match(text, /no coinciden; no doy la cifra/);
  assert.match(text, /`balanza_por_cuenta` y la balanza de comprobación/);
  assert.doesNotMatch(text, /1,?740/);
  assert.equal(said(text, [trial('1740.02'), report('1740.00')]).text, text);
  // The other figure, and one without its cents, are the same dispute.
  assert.equal(said('Son $1,740.02.', [trial('1740.02'), report('1740.00')]).blocked, true);
  assert.equal(said('Son 1740 pesos.', [trial('1740.02'), report('1740.00')]).blocked, true);
  assert.equal(said('Te deben $500.00.', [aging('800.00'), agingReport('500.00')]).blocked, true);
});

test('a cent, another company, another month and a filtered lookup are no dispute', () => {
  const text = 'Los cargos sumaron $1,740.00.';
  for (const reading of [
    trial('1740.01'),
    trial('9.00', { company: [14, 'Empresa B'] }),
    trial('9.00', { month: '2026-10' }),
    trial('9.00', { datos: { totales: undefined } }),
  ])
    assert.equal(said(text, [reading, report('1740.00')]).blocked, undefined);
  for (const reading of [
    aging('800.00', ['El total no incluye documentos en otra moneda: 1']),
    aging('800.00', [], { tercero: '[tercero-AAAAAA]' }),
  ])
    assert.equal(said('Son $500.00.', [reading, agingReport('500.00')]).blocked, undefined);
});

test('the annual close asked for on purpose is not compared', () => {
  const sources = createReportSources();
  sources.read('mcp__core__balanza_consultar', { incluir_cierre_anual: true }, trial('9.00'));
  sources.read('mcp__core__reporte_consultar', {}, report('1740.00'));
  assert.equal(sources.disputes('Son $1,740.00.'), false);
});

test('the comparison has a switch and is not shown while it is written', () => {
  const readings = [trial('9.00'), report('1740.00')];
  assert.equal(said('Son $1,740.00.', readings, { compare: false }).blocked, undefined);
  const sources = create(readings);
  assert.equal(sources.previews('a', 'Los cargos sumaron '), true);
  assert.equal(sources.previews('a', '$1,740.00'), false);
  assert.equal(sources.previews('a', ' en noviembre'), false);
  assert.equal(sources.disputes('Son $1,740.00.'), true);
  assert.match(sources.clean('Son $1,740.00.'), /no doy la cifra/);
});

test('the dispute is logged without any amount or company', (context) => {
  const lines: string[] = [];
  context.mock.method(console, 'error', (line: string) => void lines.push(line));
  said('Son $1,740.00.', [trial('9.00'), report('1740.00')]);
  assert.equal(lines.length, 1);
  assert.match(lines[0]!, /report_sources_differ/);
  assert.doesNotMatch(lines[0]!, /1740|9\.00|Empresa/);
});

test('an article is cited with its last reform when it was read', () => {
  const read = [article('LISR', '27')];
  const { text } = said('Según el artículo 27 de la LISR, debe ser indispensable.', read);
  assert.match(
    text,
    /Fuente: LISR, artículo 27, última reforma 13-11-2026, biblioteca legal de Linkoo ERP, consultada 26\/12\/2026 10:05\.$/,
  );
  assert.equal(said(text, read).text, text);
  for (const other of ['El artículo 27-A dice otra cosa.', 'El artículo 127.', 'Hay 27 facturas.'])
    assert.equal(said(other, read).text, other);
  const both = said('El art. 27 del CFF.', [article('LISR', '27'), article('CFF', '27')]).text;
  assert.match(both, /Fuente: CFF, artículo 27/);
  assert.doesNotMatch(both, /LISR/);
});

test('an open note is cited with its state', () => {
  const note = answer('Linkoo ERP · Biblioteca legal', {
    tipo: 'nota',
    nota: 'N-1',
    titulo: 'Viáticos',
    estado_de_la_nota: 'en revisión',
    secciones: 1,
  });
  assert.match(
    said('Se necesita el comprobante.', [note]).text,
    /Fuente: nota «Viáticos» \(en revisión\), biblioteca legal/,
  );
});

test('an empty report, a refusal and other tools teach nothing', () => {
  const empty = report('1740.00').replace('"estado":"ok"', '"estado":"sin_fuente"');
  assert.equal(said('Son $1,740.00.', [empty]).text, 'Son $1,740.00.');
  const sources = createReportSources();
  sources.read('web_search', {}, report('1740.00'));
  assert.equal(sources.review('Son $1,740.00.').text, 'Son $1,740.00.');
});

test('only the three closed words go without a question', () => {
  const asked = { tema: 'nomina', medida: 'promedio', tipo_de_periodo: 'mes' };
  const call = (args: unknown, tool = 'reporte_faltante_anotar') =>
    countsMissingReport('CONNECTED_MCP_CALL', { connectionId: 'c', tool, input: args });
  assert.equal(call(asked), true);
  for (const args of [
    undefined,
    {},
    { ...asked, tema: 'cuánto gana Juan' },
    { ...asked, nota: 'x' },
    { tema: 'nomina', medida: 'promedio' },
    { ...asked, medida: ['promedio'] },
  ])
    assert.equal(call(args), false);
  assert.equal(call(asked, 'banco_movimiento_proponer'), false);
  assert.equal(
    countsMissingReport('CONNECTED_HTTP', { tool: 'reporte_faltante_anotar', input: asked }),
    false,
  );
});
