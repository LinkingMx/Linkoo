import assert from 'node:assert/strict';
import test from 'node:test';
import Fastify from 'fastify';
import { z } from 'zod';
import type {
  RealtimeVoiceProvider,
  RealtimeVoiceSession,
  RealtimeVoiceStartOptions,
} from '../src/ports/realtime-voice.ts';
import type { VoiceLiveEvent, VoiceLiveStatus } from '../src/shared/voice-live.ts';
import { events, type ServerEvent } from '../src/server/events.ts';
import {
  registerVoiceLive,
  spokenResult,
  type VoiceLiveDependencies,
  type VoiceLiveSubmission,
} from '../src/server/voice-live.ts';
import { createTurnAwaiter, type TurnOutcome, type TurnSnapshot } from '../src/server/turn-wait.ts';
import { plainSpeechText } from '../src/server/speech-text.ts';
import { locale, setLocale } from '../src/shared/i18n.ts';

function fakeProvider(state: 'ready' | 'signed_out' = 'ready') {
  const started: RealtimeVoiceStartOptions[] = [];
  const spoken: string[] = [];
  const stopped: string[] = [];
  let count = 0;
  const provider: RealtimeVoiceProvider = {
    id: 'fake',
    available: () => true,
    account: async () => ({ state }),
    signIn: async () => ({
      state: 'signing_in',
      verificationUrl: 'https://example.test/device',
      userCode: 'ABCD-1234',
    }),
    cancelSignIn: async () => {},
    signOut: async () => {},
    start: async (options) => {
      started.push(options);
      const id = `session-${++count}`;
      const session: RealtimeVoiceSession = {
        id,
        sdpAnswer: 'answer-sdp',
        speak: async (text) => void spoken.push(text),
        stop: async () => void stopped.push(id),
      };
      return session;
    },
    close: async () => {},
  };
  return { provider, started, spoken, stopped };
}

async function harness(
  overrides: Partial<VoiceLiveDependencies> = {},
  accountState: 'ready' | 'signed_out' = 'ready',
) {
  const fake = fakeProvider(accountState);
  const submitted: Array<{ text: string; submission: VoiceLiveSubmission }> = [];
  const calls: string[] = [];
  let saved: string | null = null;
  const app = Fastify();
  app.setErrorHandler((error: { statusCode?: number }, _request, reply) =>
    reply
      .code(error instanceof z.ZodError ? 400 : (error.statusCode ?? 500))
      .send({ error: 'failed' }),
  );
  const live = registerVoiceLive(app, {
    ownerId: 'owner-a',
    enabled: true,
    provider: fake.provider,
    preferences: {
      get: async () => ({ liveVoice: saved as never }),
      update: async (patch) => void (saved = patch.liveVoice),
    },
    submit: async (text, submission) => {
      calls.push('submit');
      submitted.push({ text, submission });
      return { turnId: `turn-${submitted.length}` };
    },
    stopSignal: () => new AbortController().signal,
    awaitTurn: async () => ({ kind: 'final', text: 'Listo.', spoken: false }),
    progressGapMs: 0,
    ...overrides,
  });
  const trackSpeak = fake.provider.start;
  fake.provider.start = async (options) => {
    const session = await trackSpeak(options);
    const speak = session.speak;
    session.speak = async (text) => {
      calls.push('speak');
      return speak(text);
    };
    return session;
  };
  const collected: Array<{ ownerId: string; event: VoiceLiveEvent }> = [];
  const listener = (event: ServerEvent) => {
    if (event.type === 'voiceLive') collected.push({ ownerId: event.ownerId, event: event.event });
  };
  events.on('event', listener);
  await app.ready();
  return {
    app,
    live,
    fake,
    submitted,
    calls,
    collected,
    saved: () => saved,
    async begin() {
      const response = await app.inject({
        method: 'POST',
        url: '/api/voice/live/start',
        payload: { sdp: 'offer-sdp' },
      });
      assert.equal(response.statusCode, 200);
      return response.json() as { sessionId: string; sdp: string };
    },
    async close() {
      events.off('event', listener);
      await app.close();
    },
  };
}

test('live voice routes report status, validate bodies and refuse unavailable calls', async () => {
  const on = await harness();
  const status = (
    await on.app.inject({ method: 'GET', url: '/api/voice/live' })
  ).json() as VoiceLiveStatus;
  assert.equal(status.enabled, true);
  assert.equal(status.ready, true);
  assert.equal(status.voice, 'tinta');
  assert.equal(on.live.ready(), true);
  const invalid = await on.app.inject({
    method: 'PUT',
    url: '/api/voice/live/voice',
    payload: { voice: 'not-a-voice' },
  });
  assert.equal(invalid.statusCode, 400);
  const saved = await on.app.inject({
    method: 'PUT',
    url: '/api/voice/live/voice',
    payload: { voice: 'miko' },
  });
  assert.equal((saved.json() as VoiceLiveStatus).voice, 'miko');
  assert.equal(on.saved(), 'miko');
  const noSdp = await on.app.inject({ method: 'POST', url: '/api/voice/live/start', payload: {} });
  assert.equal(noSdp.statusCode, 400);
  const login = await on.app.inject({ method: 'POST', url: '/api/voice/live/account/sign-in' });
  assert.equal((login.json() as VoiceLiveStatus).account.userCode, 'ABCD-1234');
  await on.close();

  const signedOut = await harness({}, 'signed_out');
  const refused = await signedOut.app.inject({
    method: 'POST',
    url: '/api/voice/live/start',
    payload: { sdp: 'offer-sdp' },
  });
  assert.equal(refused.statusCode, 400);
  assert.equal(signedOut.fake.started.length, 0);
  await signedOut.close();

  const off = await harness({ enabled: false });
  const disabled = await off.app.inject({
    method: 'POST',
    url: '/api/voice/live/start',
    payload: { sdp: 'offer-sdp' },
  });
  assert.equal(disabled.statusCode, 400);
  assert.equal(
    ((await off.app.inject({ method: 'GET', url: '/api/voice/live' })).json() as VoiceLiveStatus)
      .ready,
    false,
  );
  await off.close();
});

test('a new live call replaces the owner call and events carry that owner', async () => {
  const h = await harness();
  const first = await h.begin();
  const second = await h.begin();
  assert.notEqual(first.sessionId, second.sessionId);
  assert.deepEqual(h.fake.stopped, [first.sessionId]);
  assert.ok(h.collected.length > 0);
  assert.ok(h.collected.every((item) => item.ownerId === 'owner-a'));
  assert.ok(
    h.collected.some(
      (item) =>
        item.event.sessionId === first.sessionId &&
        item.event.kind === 'closed' &&
        item.event.reason === 'replaced',
    ),
  );
  await h.app.inject({
    method: 'POST',
    url: '/api/voice/live/stop',
    payload: { sessionId: second.sessionId },
  });
  assert.deepEqual(h.fake.stopped, [first.sessionId, second.sessionId]);
  await h.close();
});

test('pleasantries stay out of the agent while real requests are acknowledged then submitted verbatim', async () => {
  const h = await harness();
  const { sessionId } = await h.begin();
  const delegate = h.fake.started[0]!.delegate;
  const signal = new AbortController().signal;
  assert.equal(
    await delegate({ callId: 'c1', request: '¡Hola!', signal }),
    '¡Aquí estoy! Dime en qué te ayudo.',
  );
  assert.equal(await delegate({ callId: 'c2', request: 'ok, bye', signal }), '¡Nos vemos! Bip.');
  assert.equal(await delegate({ callId: 'c3', request: 'Gracias', signal }), '¡Con gusto! Bip.');
  assert.equal(h.submitted.length, 0);

  const request = 'Revisa mi correo y dime si hay algo urgente';
  assert.equal(await delegate({ callId: 'c4', request, signal }), 'Listo.');
  assert.deepEqual(h.calls.slice(0, 2), ['speak', 'submit']);
  assert.equal(h.submitted[0]!.text, request);
  assert.equal(h.submitted[0]!.submission.displayText, request);
  assert.equal(h.submitted[0]!.submission.channel, 'web');
  assert.equal(h.submitted[0]!.submission.sourceId, `voice-live:${sessionId}:c4`);
  assert.match(
    h.submitted[0]!.submission.clientMessageId,
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/,
  );
  assert.equal(h.fake.spoken.length, 1);
  await h.close();
});

test('only one delegation runs at a time and an approval is never granted by voice', async () => {
  let release: (outcome: TurnOutcome) => void = () => {};
  const h = await harness({
    awaitTurn: () => new Promise<TurnOutcome>((resolve) => (release = resolve)),
  });
  await h.begin();
  const delegate = h.fake.started[0]!.delegate;
  const signal = new AbortController().signal;
  const first = delegate({ callId: 'a', request: 'Manda el correo a Ana', signal });
  await new Promise((resolve) => setTimeout(resolve, 10));
  const second = await delegate({ callId: 'b', request: 'Y también a Luis', signal });
  assert.match(second, /petición anterior/);
  assert.equal(h.submitted.length, 1);
  release({ kind: 'approval', title: 'Enviar correo a Ana' });
  const text = await first;
  assert.match(text, /Enviar correo a Ana/);
  assert.match(text, /botón Aprobar/);
  assert.match(text, /No apruebes/);
  assert.ok(
    h.collected.some(
      (item) => item.event.kind === 'state' && item.event.state === 'waiting_approval',
    ),
  );
  await h.close();
});

test('call limits end idle calls and progress lines are deduplicated and shortened', async () => {
  const h = await harness({
    idleMs: 30,
    awaitTurn: async (_owner, _turn, { onProgress }) => {
      const long = Array.from({ length: 40 }, (_, index) => `palabra${index}`).join(' ');
      onProgress?.(long);
      onProgress?.(long);
      onProgress?.('**Casi** listo');
      await new Promise((resolve) => setTimeout(resolve, 20));
      return { kind: 'final', text: 'Fin.', spoken: false };
    },
  });
  const { sessionId } = await h.begin();
  const delegate = h.fake.started[0]!.delegate;
  await delegate({
    callId: 'p',
    request: 'Busca algo largo',
    signal: new AbortController().signal,
  });
  const lines = h.fake.spoken.slice(1);
  assert.equal(lines.length >= 1, true);
  assert.equal(new Set(lines).size, lines.length);
  assert.ok(lines.every((line) => line.split(' ').length <= 26 && !line.includes('**')));
  await new Promise((resolve) => setTimeout(resolve, 80));
  assert.deepEqual(h.fake.stopped, [sessionId]);
  assert.ok(
    h.collected.some((item) => item.event.kind === 'closed' && item.event.reason === 'idle'),
  );
  await h.close();
});

test('spoken results strip markdown and flag long replies without approving anything', () => {
  assert.equal(
    spokenResult({
      kind: 'final',
      text: '## Título\n- **uno** [mira](https://x.test)\n`dos`',
      spoken: false,
    }),
    'Título uno mira dos',
  );
  const sentences = Array.from(
    { length: 12 },
    (_, index) => `Noticia número ${index} sobre inteligencia artificial hoy.`,
  );
  const long = spokenResult({ kind: 'final', text: sentences.join(' '), spoken: false });
  assert.ok(long.endsWith(' El detalle completo está en el chat.'));
  assert.ok(
    long.startsWith('Noticia número 0 sobre inteligencia artificial hoy. Noticia número 1'),
  );
  assert.ok(long.split(' ').length <= 70);
  assert.ok(!long.includes('Noticia número 11'));
  const one = spokenResult({ kind: 'final', text: 'a '.repeat(400), spoken: false });
  assert.ok(one.split(' ').length <= 70 && one.endsWith('en el chat.'));
  assert.equal(
    spokenResult({ kind: 'final', text: 'a'.repeat(600), spoken: false }),
    'a'.repeat(600),
  );
  assert.equal(plainSpeechText('```js\nx\n```ok'), 'ok');
  assert.match(
    spokenResult({ kind: 'question', text: '¿Cuál?', choices: ['Uno', 'Dos'] }),
    /¿Cuál\? Opciones: Uno, Dos\./,
  );
  assert.match(spokenResult({ kind: 'failed', reason: 'secret detail' }), /revise el chat/);
  assert.doesNotMatch(spokenResult({ kind: 'failed', reason: 'secret detail' }), /secret/);
});

test('a call says every amount in words and never cuts one in half', async (t) => {
  const before = locale();
  setLocale('es-MX');
  t.after(() => setLocale(before));
  const final = (text: string) => spokenResult({ kind: 'final', text, spoken: false });
  assert.equal(
    final('**Saldo:** -$3,450.00 de la F-101 del 25/12/2026, 16 %. Revisa $3,3450.00.'),
    'Saldo: menos tres mil cuatrocientos cincuenta pesos de la F-101 del 25/12/2026, 16 %. Revisa $3,3450.00.',
  );
  assert.match(
    spokenResult({
      kind: 'question',
      text: '¿Cuál pagas?\nHay una en USD',
      choices: ['$1,500.00 MXN', '20.00 USD', '$900.00'],
    }),
    /¿Cuál pagas\? Hay una en USD Opciones: mil quinientos pesos, veinte dólares estadounidenses, \$900\.00\./,
  );
  const said =
    'menos novecientos noventa y nueve millones novecientos noventa y nueve mil novecientos noventa y nueve pesos con noventa y nueve centavos';
  const words = (count: number) => 'dato '.repeat(count);
  for (const [written, spoken] of [
    ['-$999,999,999.99', said],
    ['$3,3450.00 MXN', '$3,3450.00 MXN'],
    ['$1,000.00 CAD', '$1,000.00 CAD'],
    ['8 mil 120 pesos', '8 mil 120 pesos'],
    ['veinte dólares estadounidenses', 'veinte dólares estadounidenses'],
  ])
    for (let ahead = 0; ahead <= 170; ahead++) {
      const text = `${words(ahead)}${written} ${words(200)}`;
      const outcomes: TurnOutcome[] = [
        { kind: 'final', text, spoken: false },
        { kind: 'approval', title: text },
        { kind: 'question', text, choices: [] },
      ];
      for (const outcome of outcomes) {
        const line = spokenResult(outcome);
        const rest = line.replace(spoken!, '').replace(/^.*?dato /, '');
        assert.doesNotMatch(rest, /menos|nove|centavos|\d|mil|veinte|estadounid/, `${ahead}`);
      }
    }
  const edge = (ahead: number) => final(`${words(ahead)}-$999,999,999.99 ${words(200)}`);
  assert.equal(edge(39), `${words(39)}${said}. El detalle completo está en el chat.`);
  assert.equal(edge(40), `${words(40).trim()}. El detalle completo está en el chat.`);
  const many = 'Pagaste $1,284,350.50. '.repeat(20).trim();
  assert.ok(Buffer.byteLength(many) < 600);
  assert.equal(
    final(many),
    `${'Pagaste un millón doscientos ochenta y cuatro mil trescientos cincuenta pesos con cincuenta centavos. '.repeat(4)}El detalle completo está en el chat.`,
  );
  const h = await harness({
    awaitTurn: async (_owner, _turn, { onProgress }) => {
      onProgress?.(`Van $8,120.00 y ${words(17)}$1,284,350.50 ${words(9)}`);
      await new Promise((resolve) => setTimeout(resolve, 20));
      return { kind: 'final', text: 'Fin.', spoken: true };
    },
  });
  await h.begin();
  await h.fake.started[0]!.delegate({
    callId: 'm',
    request: '¿Cuánto son $8,120.00?',
    signal: new AbortController().signal,
  });
  assert.equal(h.submitted[0]!.text, '¿Cuánto son $8,120.00?');
  assert.equal(h.fake.spoken.at(-1), `Van ocho mil ciento veinte pesos y ${words(17).trim()}.`);
  await h.close();
});

function reader(steps: TurnSnapshot[]) {
  let index = 0;
  return async () => steps[Math.min(index++, steps.length - 1)];
}
const snapshot = (overrides: Partial<TurnSnapshot>): TurnSnapshot => ({
  status: 'running',
  waitingReason: null,
  error: null,
  messages: [],
  ...overrides,
});

test('awaiting a turn resolves final, approval, question, failure and stop', async () => {
  const wait = (
    steps: TurnSnapshot[],
    signal = new AbortController().signal,
    progress?: (text: string) => void,
  ) => createTurnAwaiter(reader(steps), 5, 0)('owner-a', 'turn', { signal, onProgress: progress });

  assert.deepEqual(
    await wait([
      snapshot({}),
      snapshot({ status: 'succeeded', messages: [{ id: 'm1', text: 'Hecho', choices: [] }] }),
    ]),
    { kind: 'final', text: 'Hecho', spoken: false },
  );
  assert.deepEqual(await wait([snapshot({ status: 'running', approval: { title: 'Pagar' } })]), {
    kind: 'approval',
    title: 'Pagar',
  });
  assert.deepEqual(
    await wait([
      snapshot({
        status: 'waiting',
        waitingReason: 'question',
        messages: [{ id: 'm1', text: '¿Cuál?', choices: ['A', 'B'] }],
      }),
    ]),
    { kind: 'question', text: '¿Cuál?', choices: ['A', 'B'] },
  );
  assert.equal((await wait([snapshot({ status: 'failed', error: 'boom' })])).kind, 'failed');
  assert.equal((await wait([snapshot({ status: 'cancelled' })])).kind, 'stopped');
  assert.equal((await wait([snapshot({ status: 'succeeded' })])).kind, 'absorbed');
  const controller = new AbortController();
  const stopping = wait([snapshot({})], controller.signal);
  controller.abort();
  assert.equal((await stopping).kind, 'stopped');
});

test('awaiting a turn reports interim messages once and does not repeat them in the final result', async () => {
  const progress: string[] = [];
  const interim = { id: 'm1', text: 'Estoy revisando', choices: [] };
  const final = { id: 'm2', text: 'Ya quedó', choices: [] };
  const outcome = await createTurnAwaiter(
    reader([
      snapshot({ messages: [interim] }),
      snapshot({ messages: [interim] }),
      snapshot({ messages: [interim, final] }),
      snapshot({ status: 'succeeded', messages: [interim, final] }),
    ]),
    5,
    60,
  )('owner-a', 'turn', {
    signal: new AbortController().signal,
    onProgress: (text) => progress.push(text),
  });
  assert.deepEqual(progress, ['Estoy revisando']);
  assert.deepEqual(outcome, { kind: 'final', text: 'Ya quedó', spoken: false });

  const spokenFinal: string[] = [];
  const repeated = await createTurnAwaiter(
    reader([
      ...Array.from({ length: 12 }, () => snapshot({ messages: [final] })),
      snapshot({ status: 'succeeded', messages: [final] }),
    ]),
    5,
    15,
  )('owner-a', 'turn', {
    signal: new AbortController().signal,
    onProgress: (text) => spokenFinal.push(text),
  });
  assert.deepEqual(spokenFinal, ['Ya quedó']);
  assert.deepEqual(repeated, { kind: 'final', text: 'Ya quedó', spoken: true });
});

function lateHarness(overrides: Partial<VoiceLiveDependencies> = {}) {
  const turns = new Map<string, TurnSnapshot>();
  return {
    turns,
    ready: harness({
      awaitTurn: async () => ({ kind: 'final', text: 'Voy a buscar.', spoken: false }),
      readTurn: async (id) => turns.get(id),
      ...overrides,
    }),
  };
}

const settle = (turnId: string, status = 'succeeded') =>
  events.emit('event', { type: 'turnSettled', ownerId: 'owner-a', turnId, status });
const tick = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms));
const taskResult = (overrides: Partial<TurnSnapshot> = {}): TurnSnapshot =>
  snapshot({
    status: 'succeeded',
    source: 'task',
    channel: 'web',
    parentTurnId: 'turn-1',
    messages: [{ id: 'r', text: 'Las noticias de hoy son estas.', choices: [] }],
    ...overrides,
  });

test('a task result that settles after the ack is spoken once and keeps the call working', async () => {
  const { turns, ready } = lateHarness();
  const h = await ready;
  await h.begin();
  turns.set(
    'turn-1',
    snapshot({ status: 'succeeded', tasks: [{ id: 'task-1', status: 'running' }] }),
  );
  const text = await h.fake.started[0]!.delegate({
    callId: 'n',
    request: 'Noticias de IA de hoy',
    signal: new AbortController().signal,
  });
  assert.equal(text, 'Voy a buscar.');
  const states = () =>
    h.collected.flatMap((item) => (item.event.kind === 'state' ? [item.event.state] : []));
  assert.equal(states().at(-1), 'working');
  const before = h.fake.spoken.length;
  turns.set('task-1', taskResult());
  settle('task-1');
  settle('task-1');
  await tick();
  assert.deepEqual(h.fake.spoken.slice(before), ['Las noticias de hoy son estas.']);
  assert.equal(states().at(-1), 'speaking');
  await h.close();
});

test('quiet, proactive, unrelated and approval-only late turns follow the quiet rules', async () => {
  const { turns, ready } = lateHarness();
  const h = await ready;
  await h.begin();
  turns.set(
    'turn-1',
    snapshot({
      status: 'succeeded',
      tasks: [
        { id: 'quiet', status: 'running' },
        { id: 'proactive', status: 'running' },
        { id: 'ask', status: 'running' },
      ],
    }),
  );
  await h.fake.started[0]!.delegate({
    callId: 'q',
    request: 'Haz varias cosas',
    signal: new AbortController().signal,
  });
  const before = h.fake.spoken.length;
  turns.set('quiet', taskResult({ messages: [] }));
  turns.set('proactive', taskResult({ proactive: true }));
  turns.set('stranger', taskResult({ parentTurnId: 'elsewhere' }));
  turns.set(
    'ask',
    taskResult({ status: 'waiting', waitingReason: 'approval', approval: { title: 'X' } }),
  );
  for (const id of ['quiet', 'proactive', 'stranger', 'ask']) settle(id, 'x');
  await tick();
  assert.deepEqual(h.fake.spoken.slice(before), ['Necesito que apruebes en el chat.']);
  await h.close();
});

test('nothing is spoken after hang-up and the turn is not cancelled', async () => {
  let stopRequested = false;
  const { turns, ready } = lateHarness({
    stopSignal: () => {
      const controller = new AbortController();
      controller.signal.addEventListener('abort', () => (stopRequested = true));
      return controller.signal;
    },
  });
  const h = await ready;
  const { sessionId } = await h.begin();
  turns.set(
    'turn-1',
    snapshot({ status: 'succeeded', tasks: [{ id: 'task-1', status: 'running' }] }),
  );
  await h.fake.started[0]!.delegate({
    callId: 'z',
    request: 'Busca algo',
    signal: new AbortController().signal,
  });
  await h.app.inject({ method: 'POST', url: '/api/voice/live/stop', payload: { sessionId } });
  const before = h.fake.spoken.length;
  turns.set('task-1', taskResult());
  settle('task-1');
  await tick();
  assert.equal(h.fake.spoken.length, before);
  assert.equal(stopRequested, false);
  await h.close();
});

test('speech is serialized and pending progress is dropped when the result is ready', async () => {
  let active = 0;
  let overlap = false;
  const order: string[] = [];
  const h = await harness({
    awaitTurn: async (_owner, _turn, { onProgress }) => {
      onProgress?.('Primer avance');
      onProgress?.('Segundo avance');
      return { kind: 'final', text: 'Listo.', spoken: false };
    },
  });
  const start = h.fake.provider.start;
  h.fake.provider.start = async (options) => {
    const session = await start(options);
    const speak = session.speak;
    session.speak = async (text) => {
      active += 1;
      overlap ||= active > 1;
      order.push(text);
      await tick(15);
      await speak(text);
      active -= 1;
    };
    return session;
  };
  await h.begin();
  await h.fake.started[0]!.delegate({
    callId: 's',
    request: 'Busca algo',
    signal: new AbortController().signal,
  });
  await tick(60);
  assert.equal(overlap, false);
  assert.equal(order.length, 1);
  await h.close();
});

test('a new request is accepted while only a background task is running', async () => {
  const { turns, ready } = lateHarness();
  const h = await ready;
  await h.begin();
  turns.set(
    'turn-1',
    snapshot({ status: 'succeeded', tasks: [{ id: 'task-1', status: 'running' }] }),
  );
  const delegate = h.fake.started[0]!.delegate;
  const signal = new AbortController().signal;
  await delegate({ callId: 'a', request: 'Busca noticias', signal });
  const second = await delegate({ callId: 'b', request: 'Qué hora es', signal });
  assert.equal(second, 'Voy a buscar.');
  assert.equal(h.submitted.length, 2);
  await h.close();
});
