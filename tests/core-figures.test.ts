import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import pg from 'pg';
import { createAgentSession } from '@earendil-works/pi-coding-agent';
import { createAssistantMessageEventStream, type ToolCall } from '@earendil-works/pi-ai';
import { fauxAssistantMessage } from '@earendil-works/pi-ai/providers/faux';
import { appConfirmation } from '../src/ports/agent.ts';
import { createPiAgent } from '../src/providers/pi/index.ts';
import { createAgentRuntime } from '../src/runtime/index.ts';
import type { TurnSteps } from '../src/runtime/turn-steps.ts';
import { fakeComputer, fakeWorkspace } from './runtime-fixtures.ts';

type Step =
  | string
  | { tool: string; input?: ToolCall['arguments'] }
  | { name: string; arguments: ToolCall['arguments'] }
  | { say: string; intent?: 'update' | 'final' }
  | { stall: true }
  | { fail: true };
const receipts = [
  { id: 2, serie_folio: 'LAB-2' },
  { id: 4, serie_folio: 'LAB-4', estado_de_pago: 'Pendiente de pago' },
  { id: 6, serie_folio: 'LAB-6', estado_de_pago: 'Pagado', total: '7000.00' },
].map((receipt) => ({
  direccion: 'emitidos',
  tipo: 'ingreso',
  total: '20000.00',
  estado: 'vigente',
  ...receipt,
}));
const invoiced = {
  direccion: 'emitidos',
  moneda: 'MXN',
  importe: '110040.50',
  importe_de_notas_de_credito: '7050.25',
  conteo_de_notas_de_credito: 2,
  importe_menos_notas_de_credito: '102990.25',
};

test(
  'a figure from Core needs a lookup in the same turn and a lost link is said in the reply',
  { skip: !process.env.TEST_DATABASE_URL, timeout: 60_000 },
  async (t) => {
    const schema = `test_core_figures_${randomUUID().replaceAll('-', '').slice(0, 16)}`;
    const dataRoot = await mkdtemp(join(tmpdir(), 'nod-core-figures-'));
    const admin = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
    await admin.query(`CREATE SCHEMA ${schema}`);
    const databaseUrl = new URL(process.env.TEST_DATABASE_URL!);
    databaseUrl.searchParams.set('options', `-c search_path=${schema}`);
    process.env.DATABASE_URL = databaseUrl.href;
    process.env.PGBOSS_SCHEMA = `${schema}_boss`;
    process.env.NOD_DATA_ROOT = dataRoot;
    const db = await import('../src/server/db.ts');
    const thread = await import('../src/server/thread.ts');
    const { events } = await import('../src/server/events.ts');
    const { createPersonalService } = await import('../src/server/personal.ts');
    const { createTasks } = await import('../src/server/tasks.ts');
    const { createHistorySearch } = await import('../src/server/history.ts');
    const { createAppGrantVault } = await import('../src/server/vault-app-grants.ts');
    const { createDiscoveredConnections } = await import('../src/server/discovered-connections.ts');
    const { createTrust } = await import('../src/server/trust.ts');
    const ownerId = 'local-development';
    const key = randomBytes(32);
    const core = { connectionId: randomUUID(), pathId: randomUUID() };
    const removed =
      'Linkoo’s permission in Fixture core was removed, so it can no longer look anything up there.';
    const expired =
      'Linkoo’s permission in Fixture core has expired, so it can no longer look anything up there.';
    const again =
      'That figure came from an earlier lookup in Fixture core, so it has to be looked up again. Should I do it now?';
    let link = 'activo';
    let read: { text: string; at: string } | undefined;
    let steps: Step[] = [];
    let requests: string[] = [];
    let calls: string[] = [];
    let cards: string[] = [];
    let slow = 0;
    let counted = false;
    let frozen = false;
    let paidBy = '';
    let ahead = 0;
    const recorded: string[] = [];
    const timed: TurnSteps[] = [];
    let previews = '';
    events.on('event', (event: { type: string; text?: string }) => {
      if (event.type === 'delta') previews += event.text;
    });
    const runtime = createAgentRuntime({
      agent: createPiAgent({
        provider: 'openai',
        apiKey: 'fixture-key',
        sessionRoot: join(dataRoot, 'sessions'),
        createSession: async (options) => {
          const result = await createAgentSession(options);
          result.session.agent.streamFunction = (_model, request, options) => {
            requests.push(JSON.stringify(request.messages.slice(1)));
            const step = steps.shift() ?? 'The script is over.';
            if (typeof step === 'object' && 'stall' in step) {
              const stream = createAssistantMessageEventStream();
              const error = fauxAssistantMessage('', { stopReason: 'aborted' });
              options!.signal!.addEventListener('abort', () =>
                stream.push({ type: 'error', reason: 'aborted', error }),
              );
              return stream;
            }
            if (typeof step === 'object' && 'fail' in step) {
              const stream = createAssistantMessageEventStream();
              const error = fauxAssistantMessage('', {
                stopReason: 'error',
                errorMessage: 'Synthetic failure of the model.',
              });
              stream.push({ type: 'error', reason: 'error', error });
              return stream;
            }
            const reason = typeof step === 'string' ? 'stop' : 'toolUse';
            const message = fauxAssistantMessage(
              typeof step === 'string'
                ? step
                : [
                    {
                      type: 'toolCall' as const,
                      id: randomUUID(),
                      ...('name' in step
                        ? step
                        : 'say' in step
                          ? {
                              name: 'send_message',
                              arguments: { text: step.say, intent: step.intent ?? 'update' },
                            }
                          : {
                              name: 'apps',
                              arguments: {
                                action: 'CONNECTED_MCP_CALL',
                                args: { ...core, tool: step.tool, input: step.input ?? {} },
                              },
                            }),
                    },
                  ],
              { stopReason: reason },
            );
            const stream = createAssistantMessageEventStream();
            stream.push({ type: 'start', partial: message });
            if (typeof step === 'string')
              stream.push({ type: 'text_delta', contentIndex: 0, delta: step, partial: message });
            stream.push({ type: 'done', reason, message });
            return stream;
          };
          return result;
        },
      }),
      computer: fakeComputer(),
      workspace: fakeWorkspace(),
      timed: (_turnId, steps) => timed.push(steps),
    });
    try {
      await db.initializeDatabase();
      await thread.initializeThreads();
      const personal = createPersonalService({
        pool: db.pool,
        ownerId,
        scheduler: thread.boss,
        enqueueTurn: thread.enqueueTurn,
        refresh() {},
      });
      await personal.initialize({ workers: false });
      await createTasks({ pool: db.pool, ownerId }).initialize();
      const grantVault = await createAppGrantVault(db.pool, {
        ownerId,
        keyStore: { id: 'fixture', configured: true, getKey: async () => key },
      });
      const discovered = await createDiscoveredConnections(db.pool, {
        ownerId,
        baseUrl: 'http://localhost:4310',
        grantVault,
        transport: {
          validateEndpoint: async (endpoint) => endpoint,
          http: async () => assert.fail('Unexpected HTTP action.'),
          listTools: async () => ({ tools: [] }),
          callTool: async (_endpoint, _headers, tool) => {
            calls.push(tool);
            ahead += slow;
            if (frozen)
              return {
                content: [
                  {
                    type: 'text',
                    text: `El sistema contable tardó demasiado.\n${JSON.stringify({
                      estado: 'no_disponible',
                      solicitud_id: 'synthetic',
                      motivo: 'tiempo_agotado',
                      mensaje:
                        'El sistema contable tardó demasiado en responder. No hay cifra que dar.',
                    })}`,
                  },
                ],
              };
            if (read && tool === 'bancos_saldo')
              return {
                content: [
                  { type: 'text', text: read.text },
                  {
                    type: 'text',
                    text: JSON.stringify({
                      solicitud_id: 'synthetic',
                      estado: 'ok',
                      datos: { saldo: '815328.00' },
                      alcance: { consultado_en: read.at },
                    }),
                  },
                ],
              };
            if (tool === 'reporte_consultar')
              return {
                content: [
                  {
                    type: 'text',
                    text: JSON.stringify({
                      solicitud_id: 'synthetic',
                      estado: 'ok',
                      alcance: {
                        razon_social: { id: 1, nombre: 'Empresa A' },
                        periodo: { desde: '2026-11-01', hasta: '2026-11-30' },
                        fuente: 'Linkoo ERP · Reporte ventas_por_mes',
                        consultado_en: '2026-12-26T10:05:00-06:00',
                      },
                      datos: {
                        reporte: 'ventas_por_mes',
                        columnas: ['mes', 'importe'],
                        totales: [['TOTAL', '43250.10']],
                        renglones: [['2026-11', '43250.10']],
                      },
                    }),
                  },
                ],
              };
            if (tool === 'comprobantes_buscar')
              return {
                content: [
                  {
                    type: 'text',
                    text: `Comprobantes de la empresa.\n${JSON.stringify({
                      solicitud_id: 'synthetic',
                      estado: 'ok',
                      datos: {
                        ...(counted ? { conteo: 3, sumas_de_ingreso_vigentes: [] } : {}),
                        sumas: [invoiced],
                        comprobantes: paidBy
                          ? [
                              ...receipts,
                              {
                                id: 9,
                                serie_folio: 'P-9',
                                direccion: 'emitidos',
                                tipo: 'pago',
                                estado: 'vigente',
                                pagos: [
                                  { importe: '7000.00', facturas: [{ serie_folio: paidBy }] },
                                ],
                              },
                            ]
                          : receipts,
                      },
                      alcance: { consultado_en: '2026-12-25T07:55:00-06:00' },
                    })}`,
                  },
                ],
              };
            const answer =
              link === 'activo'
                ? {
                    estado: 'ok',
                    datos:
                      tool === 'enlace_estado'
                        ? { enlace: link }
                        : {
                            saldo: '815328.00',
                            consultado_en: '2026-12-24T04:10:00-06:00',
                            fuente: 'https://core.mx/a/b',
                          },
                  }
                : { estado: 'denegada', motivo: link };
            return {
              content: [
                { type: 'text', text: JSON.stringify({ solicitud_id: 'synthetic', ...answer }) },
              ],
            };
          },
        },
        oauth: {} as Parameters<typeof createDiscoveredConnections>[1]['oauth'],
      });
      await db.pool.query(
        'INSERT INTO discovered_connections(id,owner_id,service,name,account_name,paths) VALUES($1,$2,$3,$4,$5,$6)',
        [
          core.connectionId,
          ownerId,
          'fixture-core',
          'Fixture core',
          'Fixture account',
          JSON.stringify([{ id: core.pathId, kind: 'mcp', endpoint: 'https://core.test/mcp' }]),
        ],
      );
      await grantVault.put(core.connectionId, 'synthetic-token');
      let reviewed = 0;
      const trust = createTrust({
        pool: db.pool,
        ownerId,
        review: async () => {
          reviewed++;
          return { run: true, source: 'message:0' };
        },
      });
      await thread.startThreadWorkers({
        runTurn: runtime.runTurn,
        coreAccess: discovered.coreAccess,
        browserStep: async () => 'run',
        speech: {
          synthesize: async (text) => {
            recorded.push(text);
            return { bytes: Buffer.from('synthetic'), fileName: 'a.mp3', mimeType: 'audio/mpeg' };
          },
        },
        requestCredential: async () => assert.fail('Unexpected credential request.'),
        manage: async () => assert.fail('Unexpected management.'),
        integration: async (turn, action, args, options) => {
          const values = args as Record<string, unknown>;
          if ((await trust.check(turn, action, values, options?.signal)).confirm) {
            cards.push(String(values.tool));
            return { [appConfirmation]: 'synthetic-approval' };
          }
          return discovered.execute(action, values, turn, options?.signal);
        },
      });
      const ask = async (text: string, script: Step[]) => {
        steps = [...script];
        requests = [];
        calls = [];
        cards = [];
        previews = '';
        const { turnId } = await thread.submitUserMessage(text);
        let status = '';
        for (let attempt = 0; attempt < 1000; attempt++) {
          const { rows } = await db.pool.query('SELECT status,error FROM turns WHERE id=$1', [
            turnId,
          ]);
          status = rows[0].status;
          if (['succeeded', 'waiting', 'failed'].includes(status)) break;
          await delay(10);
        }
        const { rows } = await db.pool.query<{ text: string }>(
          "SELECT text FROM messages WHERE turn_id=$1 AND role='assistant' ORDER BY created_at,id",
          [turnId],
        );
        return { status, replies: rows.map((row) => row.text) };
      };
      const fresh = async () => {
        link = 'activo';
        await db.pool.query('TRUNCATE messages,turns,turn_events CASCADE');
        await db.pool.query('UPDATE threads SET chat_restarted_at=clock_timestamp()');
        const first = await ask('What is the bank balance?', [
          { tool: 'bancos_saldo' },
          'The balance is $815,328.00, two thirds of the total.',
        ]);
        assert.deepEqual(first, {
          status: 'succeeded',
          replies: ['The balance is $815,328.00, two thirds of the total.'],
        });
      };
      const seen = () => requests.join('\n');

      for (const [state, notice] of [
        ['delegacion_revocada', removed],
        ['delegacion_vencida', expired],
      ] as const)
        await t.test(`${state}: the model answers from the conversation`, async () => {
          await fresh();
          link = state;
          const result = await ask('And the balance now?', [
            'According to my last reading it was $815,328.00.',
          ]);
          assert.deepEqual(result.replies, [notice]);
          assert.deepEqual(calls, ['enlace_estado']);
          assert.doesNotMatch(seen(), /815,?328|two thirds/);
          assert.match(seen(), /This answer is withheld/);
          assert.doesNotMatch(previews, /815,?328/);
          const later = await ask('Thanks, what can you do for me?', ['I can help with mail.']);
          assert.deepEqual(later.replies, ['I can help with mail.']);
        });

      await t.test(
        'a saved report is cited by code, and an unread figure still stops',
        async () => {
          await fresh();
          const cited =
            'Fuente: reporte `ventas_por_mes`, Empresa A, 01/11/2026 a 30/11/2026, consultado 26/12/2026 10:05.';
          const good = await ask('¿Cuánto vendí en noviembre?', [
            { tool: 'reporte_consultar' },
            'Vendiste $43,250.10 en noviembre.',
          ]);
          assert.deepEqual(good.replies, [`Vendiste $43,250.10 en noviembre.\n\n${cited}`]);
          const bad = await ask('¿Y en total?', [
            { tool: 'reporte_consultar' },
            'Vendiste $99,111.22 en total.',
            'Vendiste $99,111.22 en total.',
            'Vendiste $99,111.22 en total.',
          ]);
          assert.doesNotMatch(bad.replies.join(), /99,111/);
        },
      );

      await t.test('counting a missing report asks no one', async () => {
        await fresh();
        reviewed = 0;
        const asked = { tema: 'nomina', medida: 'promedio', tipo_de_periodo: 'mes' };
        await ask('¿Cuál es el promedio?', [
          { tool: 'reporte_faltante_anotar', input: asked },
          'Ningún reporte guardado lo contesta todavía.',
        ]);
        assert.equal(reviewed, 0);
        assert.deepEqual(cards, []);
        assert.ok(calls.includes('reporte_faltante_anotar'));
        await ask('¿Y otra cosa?', [
          { tool: 'reporte_faltante_anotar', input: { ...asked, tema: 'el sueldo de Juan' } },
          'Ningún reporte guardado lo contesta todavía.',
        ]);
        assert.equal(reviewed, 1);
      });

      await t.test('delegacion_revocada: Core denies and the model quotes the past', async () => {
        await fresh();
        link = 'delegacion_revocada';
        const result = await ask('And the balance now?', [
          { tool: 'bancos_saldo' },
          'Core said no, but earlier today it was 815,328.',
        ]);
        assert.deepEqual(result.replies, [removed]);
        const words = await ask('How much of the total was it?', [
          { tool: 'bancos_saldo' },
          'It was close to two thirds.',
        ]);
        assert.deepEqual(words.replies, [removed]);
        assert.doesNotMatch(previews, /thirds/);
        const offer = await ask('Can you look again?', [
          { tool: 'bancos_saldo' },
          'Would you like to link it again?',
        ]);
        assert.deepEqual(offer.replies, [`${removed}\n\nWould you like to link it again?`]);
      });

      await t.test('delegacion_revocada: the model starts a link on its own', async () => {
        await fresh();
        link = 'delegacion_revocada';
        const result = await ask('And the balance now?', [
          { tool: 'bancos_saldo' },
          { tool: 'enlace_iniciar' },
          'It was $815,328.00.',
        ]);
        assert.equal(result.status, 'waiting');
        assert.deepEqual(cards, ['enlace_iniciar']);
        assert.equal(calls.includes('enlace_iniciar'), false);
        assert.deepEqual(result.replies, [removed]);
      });

      await t.test('an active link asks for a new lookup once and then answers', async () => {
        await fresh();
        const result = await ask('Tell me the balance again', [
          'It is $815,328.00.',
          { tool: 'bancos_saldo' },
          'Today the balance is $815,328.00.',
        ]);
        assert.deepEqual(result.replies, ['Today the balance is $815,328.00.']);
        assert.deepEqual(calls, ['enlace_estado', 'bancos_saldo']);
        assert.doesNotMatch(requests[0]!, /815,?328|two thirds/);
        assert.match(requests[0]!, /Figures from this earlier reading are withheld/);
        const insists = await ask('And again?', ['It is $815,328.00.', 'Still $815,328.00.']);
        assert.deepEqual(insists.replies, [again]);
        assert.equal(calls.includes('bancos_saldo'), false);
      });

      await t.test(
        'an amount with impossible thousands goes back once, even just read',
        async () => {
          await fresh();
          const bad = 'The balance is $815,3280.00.';
          const right = 'The balance is $815,328.00.';
          const badly =
            'An amount in my answer came out badly written, so I left the answer out rather than give you a wrong figure. Should I look it up again in Fixture core?';
          const corrected = await ask('And the balance now?', [
            { tool: 'bancos_saldo' },
            bad,
            right,
          ]);
          assert.deepEqual(corrected.replies, [right]);
          assert.match(requests.at(-1)!, /815,3280\.00 is not a possible amount/);
          assert.doesNotMatch(previews, /3280/);
          const insists = await ask('And now?', [{ tool: 'bancos_saldo' }, bad, bad]);
          assert.deepEqual(insists, { status: 'succeeded', replies: [badly] });
          const both = await ask('And again?', [right, { tool: 'bancos_saldo' }, bad, right]);
          assert.deepEqual(both.replies, [right]);
          const own = 'Noted: you wrote $3,3450.00.';
          assert.deepEqual((await ask('Note $3,3450.00', [own])).replies, [own]);
        },
      );

      await t.test('an amount that nothing read gives does not reach the person', async () => {
        await fresh();
        const unread =
          'An amount in my answer does not appear in anything I read, so I left the answer out rather than give you a wrong figure. Should I look it up again in Fixture core?';
        const balance: Step = { tool: 'bancos_saldo' };
        const receipts: Step = { tool: 'comprobantes_buscar' };
        const right = 'The balance is $815,328.00.';
        const swapped = 'The balance is $813,528.00.';
        const corrected = await ask('And the balance now?', [balance, swapped, right]);
        assert.deepEqual(corrected.replies, [right]);
        assert.match(requests.at(-1)!, /nothing read in this conversation gives \$813,528\.00/);
        assert.doesNotMatch(previews, /813,528/);
        for (const wrong of [
          swapped,
          'The balance is about 851 mil pesos.',
          'The balance is $815,328.00, with $20,000.00 more it is $835,238.00.',
          'The balance is $815,328.00, and 10% of it is $81,523.80.',
          'If only 70% is paid, you get $570,792.60.',
          'The balance is $815,328.00, times 12 it is $9,783,963.00.',
          'The balance is $815,328.00, in all it is $9,783,936.00.',
          'Three amounts give $815,328.00, an average of $271,767.00.',
          'The balance is $815,328.00; $101,916.00 is due on 8 invoices.',
        ]) {
          const insists = await ask('And now?', [balance, receipts, wrong, wrong]);
          assert.deepEqual(insists, { status: 'succeeded', replies: [unread] });
        }
        for (const good of [
          'The balance is about 815 mil pesos.',
          'The balance is $815,328.00, and 10% of it is $81,532.80.',
          'If only 70% is paid, you get $570,729.60.',
          'De los $20,000.00 te pagan el 70 por ciento: $14,000.',
          'Si solo pagan el **70 %**, te entran $570,729.60 y quedan $244,598.40.',
          'The balance is $815,328.00, with $20,000.00 more it is $835,328.00.',
          'The balance is $815,328.00, without $20,000.00 it is $795,328.00.',
          'The balance is $815,328.00, times 12 it is $9,783,936.00.',
          '$9,783,936.00, which is **$815,328.00** × **12**.',
          'Son $815,328.00 por doce meses: $9,783,936.00.',
          'It is $815,328.00 in 8 invoices, an average of $101,916.00.',
          'Son $815,328.00 en 7 facturas: en promedio $116,475.43 cada una, unos $116,475 por factura.',
          'Between $815,328.00 and $20,000.00 the average is $417,664.00.',
          'Son $815,328.00 en 8 facturas; sin la nota de $20,000.00, el promedio baja a $99,416.00.',
          'On 2026-12-25, 5 receipts, LAB-3540, 12.5% done.',
          'The balance is $20,000.00.',
        ])
          assert.deepEqual((await ask('And now?', [balance, receipts, good])).replies, [good]);
        const own = await ask('How much is $1,250 plus $3,480.50?', ['It is $4,730.50.']);
        assert.deepEqual(own.replies, ['It is $4,730.50.']);
        const yearly = await ask('Multiply $1,244,850.35 by 12', ['It is $14,938,204.20.']);
        assert.deepEqual(yearly.replies, ['It is $14,938,204.20.']);
        const later = await ask('And the rent?', ['It is $1,234.00.', 'It is $1,234.00.']);
        assert.deepEqual(later.replies, [unread]);
        const record = (text: string): Step => ({ name: 'create_audio', arguments: { text } });
        const find: Step = {
          name: 'nod_tool_search',
          arguments: { query: 'create_audio', limit: 1 },
        };
        await ask('Record it', [balance, find, record(swapped), record(right), 'Done.']);
        assert.deepEqual(recorded, [right]);
        assert.match(requests.join(), /Not recorded: this repeats a figure/);
      });

      await t.test('a turn whose correction fails still ends with an answer', async () => {
        await fresh();
        const look: Step = { tool: 'comprobantes_buscar' };
        const wrong = 'LAB-6 is for $20,000.00.';
        const final: Step = { say: wrong, intent: 'final' };
        const fail: Step = { fail: true };
        const cases: Record<string, Step[]> = {
          'the model fails while it corrects': [look, wrong, fail, fail, fail, fail],
          'the correction is empty': [look, wrong, '', '', '', ''],
          'the correction looks up again and then fails': [look, wrong, look, fail, fail, fail],
          'the model fails after its message was sent back': [look, final, fail, fail, fail, fail],
          'the model says nothing after its message was sent back': [look, final, '', '', '', ''],
          'both messages are sent back and the model fails': [look, final, final, fail, fail, fail],
        };
        for (const [name, script] of Object.entries(cases)) {
          const result = await ask('How much is LAB-6?', script);
          assert.equal(result.status, 'succeeded', name);
          assert.equal(result.replies.length, 1, name);
          assert.match(result.replies[0]!, /^An amount in my answer does not match/, name);
        }
        const right = 'LAB-6 is for $7,000.00.';
        const recovered = await ask('How much is LAB-6?', [look, final, right, fail, fail]);
        assert.deepEqual(recovered.replies, [right]);
      });

      await t.test('a wrong number of receipts goes back once and then stays out', async () => {
        await fresh();
        counted = true;
        try {
          const look: Step = { tool: 'comprobantes_buscar' };
          const wrong = 'Emitiste 4 facturas.';
          const right = 'Emitiste 3 facturas.';
          const corrected = await ask('¿Cuántas facturas emití?', [look, wrong, right]);
          assert.deepEqual(corrected.replies, [right]);
          assert.match(requests.at(-1)!, /do not count «4 facturas».*3 in all; 3 de ingreso/);
          assert.doesNotMatch(previews, /4 facturas/);
          const insists = await ask('¿Cuántas facturas emití?', [look, wrong, wrong]);
          assert.equal(insists.status, 'succeeded');
          assert.equal(insists.replies.length, 1);
          assert.match(insists.replies[0]!, /^A number of receipts in my answer does not match/);
          const before = recorded.length;
          await ask('Dímelo en audio', [
            look,
            { name: 'nod_tool_search', arguments: { query: 'create_audio', limit: 1 } },
            { name: 'create_audio', arguments: { text: wrong } },
            right,
          ]);
          assert.equal(recorded.length, before);
          assert.match(requests.at(-1)!, /Not recorded: the lookups of this turn do not count/);
        } finally {
          counted = false;
        }
      });

      await t.test('an answer has a limit of time, for corrections and for lookups', async (t) => {
        await fresh();
        const real = Date.now;
        t.mock.method(Date, 'now', () => real() + ahead);
        const balance: Step = { tool: 'bancos_saldo' };
        const right = 'The balance is $815,328.00.';
        slow = 40_000;
        try {
          const began = performance.now();
          const cut = await ask('And the balance now?', [
            balance,
            'The balance is $813,528.00.',
            { stall: true },
          ]);
          const took = performance.now() - began;
          assert.equal(cut.status, 'succeeded');
          assert.equal(cut.replies.length, 1);
          assert.match(cut.replies[0]!, /^An amount in my answer does not appear/);
          assert.ok(took > 4_900 && took < 9_000, String(took));
          const two = await ask('And now?', [balance, balance, balance, right]);
          assert.deepEqual(two.replies, [right]);
          assert.equal(calls.filter((tool) => tool === 'bancos_saldo').length, 2);
          assert.match(seen(), /Not run: the person has been waiting for 45 seconds/);
          assert.deepEqual((await ask('Thanks. And now?', [balance, right])).replies, [right]);
        } finally {
          slow = 0;
        }
      });

      await t.test('the time of each step is kept without the conversation', async () => {
        await fresh();
        timed.length = 0;
        await ask('And the balance now?', [
          { tool: 'bancos_saldo' },
          'The balance is $813,528.00.',
          'The balance is $815,328.00.',
        ]);
        assert.equal(timed.length, 1);
        const { status, corrections, steps, ms } = timed[0]!;
        assert.deepEqual([status, corrections], ['succeeded', 1]);
        assert.deepEqual(
          steps.map((step) => [step.step, step.name, step.status, step.correction]),
          [
            ['prepare', undefined, undefined, undefined],
            ['model', 'faux/faux-1', 'succeeded', undefined],
            ['tool', 'apps/bancos_saldo', 'succeeded', undefined],
            ['model', 'faux/faux-1', 'succeeded', undefined],
            ['reply', undefined, 'unread_figure', undefined],
            ['model', 'faux/faux-1', 'succeeded', true],
            ['reply', undefined, 'succeeded', undefined],
          ],
        );
        for (const step of steps) assert.ok(step.at >= 0 && step.at + step.ms <= ms + 2);
        assert.doesNotMatch(JSON.stringify(timed), /balance|81\d,?\d{3}|Core/);
      });

      await t.test('a system that ran out of time is not asked again in that turn', async () => {
        await fresh();
        const balance: Step = { tool: 'bancos_saldo' };
        const without = 'I could not get the balance: the accounting system took too long.';
        frozen = true;
        try {
          const cut = await ask('And the balance now?', [
            balance,
            balance,
            { tool: 'comprobantes_buscar' },
            without,
          ]);
          assert.deepEqual(cut, { status: 'succeeded', replies: [without] });
          assert.deepEqual(
            calls.filter((tool) => tool !== 'enlace_estado'),
            ['bancos_saldo'],
          );
          assert.match(seen(), /Not run: the accounting system behind this connection/);
          await ask('And now?', [balance, without]);
          assert.ok(calls.includes('bancos_saldo'));
        } finally {
          frozen = false;
        }
        const right = 'The balance is $815,328.00.';
        assert.deepEqual((await ask('Try again', [balance, right])).replies, [right]);
      });

      await t.test('a month taken to the year may leave the twelve unsaid', async () => {
        await fresh();
        const look: Step = { tool: 'comprobantes_buscar' };
        const month = 'The credit notes of the month are for $7,050.25';
        for (const wrong of [
          `${month}: annualized, $84,630.00.`,
          `${month}, and then $84,603.00.`,
        ]) {
          const kept = 'I will not take one month to the whole year.';
          assert.deepEqual((await ask('And the notes?', [look, wrong, kept])).replies, [kept]);
          assert.match(requests.at(-1)!, /nothing read in this conversation gives/);
        }
        const yearly = `${month}: annualized, $84,603.00.`;
        const { replies } = await ask('And the notes?', [look, yearly]);
        assert.ok(replies.length === 1 && replies[0]!.startsWith(yearly), replies.join());
      });

      await t.test("the person's own figures and other answers pass", async () => {
        await fresh();
        for (const amount of ['$900,000.00', '$815,328.00']) {
          const result = await ask(`My goal is ${amount} for 2027, note it`, [
            `Noted: ${amount} for 2027.`,
          ]);
          assert.deepEqual(result.replies, [`Noted: ${amount} for 2027.`]);
        }
      });

      await t.test('an invented link and a wrong zone do not reach the person', async () => {
        await fresh();
        const invented = 'It is $815,328.00, see [Linkoo](https://app.linking.mx/).';
        const result = await ask('And the balance now?', [
          { tool: 'bancos_saldo' },
          invented,
          'It is $815,328.00 at 04:10 UTC. See https://app.linking.mx/ or https://core.mx/a.',
        ]);
        assert.deepEqual(result.replies, [
          'It is $815,328.00 at 04:10 UTC-6. See (link left out: it was not checked) or https://core.mx/a.',
        ]);
        assert.match(requests.at(-1)!, /Never guess an address/);
        assert.doesNotMatch(previews, /app\.linking/);
        const own = await ask('Save https://app.linking.mx/ for me', [
          'Noted: https://app.linking.mx/',
        ]);
        assert.deepEqual(own.replies, ['Noted: https://app.linking.mx/']);
      });

      await t.test('a receipt whose payment is unknown is not called paid or pending', async () => {
        await fresh();
        const known = 'LAB-2 is from November 10. LAB-4 is still pending.';
        const honest = 'It is not known whether LAB-2 is paid. LAB-4 is still pending.';
        const look: Step = { tool: 'comprobantes_buscar' };
        const asked = 'Has LAB-2 been paid?';
        const corrected = await ask(asked, [look, 'No. LAB-2 is still unpaid.', honest]);
        assert.deepEqual(corrected.replies, [honest]);
        assert.match(requests.at(-1)!, /no lookup says whether LAB-2 is paid/);
        assert.doesNotMatch(previews, /unpaid/);
        const insists = await ask(asked, ['No. LAB-2 is still unpaid.', `No. ${known}`]);
        assert.equal(insists.status, 'succeeded');
        assert.equal(insists.replies.length, 1);
        assert.match(insists.replies[0]!, /^It is not known whether this is paid.*: LAB-2\./);
        assert.ok(insists.replies[0]!.endsWith(known));
        const stubborn = await ask(asked, [
          { say: 'LAB-2 is still unpaid.', intent: 'final' },
          { say: 'LAB-2 is still unpaid.', intent: 'final' },
        ]);
        assert.equal(stubborn.replies.length, 1);
        assert.doesNotMatch(stubborn.replies[0]!, /unpaid/);
        const twice = 'LAB-2 is still unpaid, see https://app.linking.mx/.';
        const both = await ask(asked, [twice, twice]);
        assert.equal(both.status, 'succeeded');
        assert.equal(both.replies.length, 1);
        assert.doesNotMatch(both.replies[0]!, /unpaid|app\.linking/);
        const other = await ask('And LAB-4?', [look, 'LAB-4 is still pending.']);
        assert.deepEqual(other.replies, ['LAB-4 is still pending.']);
        const same = await ask('Is that invoice still pending?', ['Yes, it is still pending.']);
        assert.deepEqual(same.replies, ['Yes, it is still pending.']);
        assert.match(previews, /still pending/);
      });

      await t.test('an amount of another receipt goes back once and then stays out', async () => {
        await fresh();
        const look: Step = { tool: 'comprobantes_buscar' };
        const wrong = 'LAB-6 is for $20,000.00.';
        const right = 'LAB-6 is for $7,000.00.';
        const corrected = await ask('How much is LAB-6?', [look, wrong, right]);
        assert.deepEqual(corrected.replies, [right]);
        assert.match(requests.at(-1)!, /Copy each amount from the row of its own folio/);
        assert.doesNotMatch(previews, /20,000/);
        const insists = await ask('How much is LAB-6?', [
          look,
          { say: wrong, intent: 'final' },
          { say: wrong, intent: 'final' },
        ]);
        assert.equal(insists.status, 'succeeded');
        assert.equal(insists.replies.length, 1);
        assert.match(insists.replies[0]!, /does not match the receipt/);
        const spoken: Step = {
          name: 'create_audio',
          arguments: { text: wrong, fileName: 'answer.mp3' },
        };
        const before = recorded.length;
        const voiced = await ask('Say how much LAB-6 is', [
          look,
          { name: 'nod_tool_search', arguments: { query: 'create_audio', limit: 1 } },
          spoken,
          right,
        ]);
        assert.deepEqual(voiced.replies, [right]);
        assert.equal(recorded.length, before);
        assert.match(requests.at(-1)!, /its own reading does not have/);
      });

      await t.test('the model is told the only receipt of its previous answer', async () => {
        await fresh();
        const look: Step = { tool: 'comprobantes_buscar' };
        const said = 'LAB-6 is for $7,000.00.';
        await ask('How much is LAB-6?', [look, said]);
        const latest = () => JSON.stringify(JSON.parse(requests[0]!).at(-1));
        await ask('Is it already paid?', [look, 'Yes, LAB-6 is paid.']);
        assert.match(latest(), /previousReceipt[^}]*LAB-6/);
        await ask('And LAB-4?', [look, 'LAB-4 is still pending.']);
        assert.match(latest(), /And LAB-4/);
        assert.doesNotMatch(latest(), /previousReceipt/);
        paidBy = 'LAB-6';
        try {
          const both = 'P-9 pays LAB-6: $7,000.00.';
          await ask('What does P-9 pay?', [look, both]);
          await ask('Is it issued?', [look, 'Yes.']);
          assert.match(latest(), /previousReceipt[^}]*P-9/);
        } finally {
          paidBy = '';
        }
      });

      await t.test('a sum reaches the owner with its credit notes', async () => {
        await fresh();
        const look: Step = { tool: 'comprobantes_buscar' };
        const said = 'You invoiced $110,040.50 MXN.';
        const short = await ask('How much did we invoice?', [look, said]);
        assert.equal(short.status, 'succeeded');
        assert.deepEqual(short.replies, [
          `${said}\n\nInvoiced to customers in MXN, before credit notes: $110,040.50. Credit notes: $7,050.25 (2). After subtracting them: $102,990.25.`,
        ]);
        const whole = 'You invoiced $110,040.50, less $7,050.25 in credit notes: $102,990.25.';
        assert.deepEqual((await ask('And now?', [look, whole])).replies, [whole]);
      });

      await t.test('the local hour of a reading does not reach the person as UTC', async () => {
        for (const [zone, at] of [
          ['', '2026-12-25T12:22:57+00:00'],
          [' (UTC-6)', '2026-12-25T06:22:57-06:00'],
        ]) {
          await fresh();
          read = { text: `$815,328.00, consultado el 25/12/2026 06:22${zone}.`, at: at! };
          const result = await ask('And the balance now?', [
            { tool: 'bancos_saldo' },
            'It is $815,328.00, consultado el 25/12/2026 06:22 (UTC).',
          ]);
          read = undefined;
          assert.deepEqual(result.replies, [
            'It is $815,328.00, consultado el 25/12/2026 06:22 (UTC-6).',
          ]);
          assert.doesNotMatch(previews, /\(UTC\)/);
        }
      });

      await t.test('the last evening of the year is still that day in Mexico', async (t) => {
        await db.pool.query('TRUNCATE messages,turns,turn_events CASCADE');
        await ask('Close the books of the synthetic company', ['Done.']);
        await db.pool.query("UPDATE messages SET created_at='2027-01-01T03:20:00Z'");
        const search = createHistorySearch({ pool: db.pool, ownerId });
        const day = { query: 'books', from: '2026-12-31', to: '2026-12-31' };
        assert.equal((await search(day)).totalMatches, 1);
        t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-01-01T03:30:00Z') });
        await ask('What day is it?', ['It is the last day of the year.']);
        const latest = JSON.stringify(JSON.parse(requests[0]!).at(-1));
        assert.match(latest, /Current local time: 2026-12-31T21:30:00-06:00/);
        assert.match(latest, /2026-12-31T21:20:00-06:00/);
        assert.doesNotMatch(latest, /2027-01-01/);
      });

      await t.test('a card with an English note in a Spanish answer goes back once', async () => {
        await fresh();
        const send = (caption: string): Step => ({
          name: 'send_message',
          arguments: {
            text: 'Estas son las facturas de la empresa que siguen vigentes.',
            intent: 'final',
            presentation: {
              version: 1,
              type: 'facts',
              title: 'Facturas de noviembre',
              caption,
              sources: [],
              items: [{ label: 'Facturas de la empresa', value: '3' }],
            },
          },
        });
        const captions = async () =>
          (
            await db.pool.query<{ caption: string }>(
              "SELECT presentation->>'caption' AS caption FROM messages WHERE presentation IS NOT NULL",
            )
          ).rows.map(({ caption }) => caption);
        const english = 'Sums are for vigente ingreso receipts only.';
        const spanish = 'Las sumas son solo de comprobantes de ingreso vigentes.';
        await ask('Enséñame las facturas', [send(english), send(spanish)]);
        assert.match(requests[1]!, /presentation\.caption is in English/);
        assert.deepEqual(await captions(), [spanish]);
        await fresh();
        await ask('Enséñame las facturas', [send(english), send(english)]);
        assert.deepEqual(await captions(), [english]);
      });

      // Nothing was read here, so every address the scripted model writes is invented.
      const plain = async (script: Step[]) => {
        await db.pool.query('TRUNCATE messages,turns,turn_events CASCADE');
        const result = await ask('Where do I sign in to the portal?', script);
        assert.doesNotMatch(result.replies.join('\n') + previews, /portal\.linking/);
        assert.equal(result.status, 'succeeded');
        return result.replies;
      };
      const guess = 'Sign in at [the portal](https://portal.linking.mx/login).';
      const bare = 'It is https://portal.linking.mx/login now.';
      const left = 'It is (link left out: it was not checked) now.';

      await t.test('an invented address goes back to the model once', async () => {
        const honest = 'I do not have that address.';
        assert.deepEqual(await plain([guess, honest]), [honest]);
        assert.equal(requests.length, 2);
        assert.match(requests[1]!, /Never guess an address/);
      });

      await t.test('a model that insists is corrected by the server', async () => {
        assert.deepEqual(await plain([guess, bare]), [left]);
        assert.equal(requests.length, 2);
      });

      await t.test('an invented address in a message sent during the turn', async () => {
        const honest = 'I am still looking for the address.';
        assert.deepEqual(await plain([{ say: guess }, { say: honest }, bare]), [honest, left]);
        assert.match(requests[1]!, /Never guess an address/);
        const last: Step = { say: bare, intent: 'final' };
        assert.deepEqual(await plain([last, last]), [left]);
        assert.equal(requests.length, 2);
      });

      await t.test('a history search does not bring the figure back', async () => {
        await fresh();
        const search = createHistorySearch({ pool: db.pool, ownerId });
        const found = await search({ query: 'balance' });
        const answer = found.messages.find((message) => message.role === 'assistant')!;
        assert.doesNotMatch(answer.text, /815,?328|two thirds/);
        const around = await search({ around: answer.id });
        assert.doesNotMatch(JSON.stringify(around.messages), /815,328/);
      });
    } finally {
      await thread.stopThreadWorkers?.();
      await runtime.dispose();
      await db.pool.end().catch(() => {});
      await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
      await admin.query(`DROP SCHEMA IF EXISTS ${schema}_boss CASCADE`);
      await admin.end();
      await rm(dataRoot, { recursive: true, force: true });
    }
  },
);
