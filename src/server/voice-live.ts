import { createHash } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type {
  RealtimeDelegation,
  RealtimeVoiceEvent,
  RealtimeVoiceProvider,
  RealtimeVoiceSession,
} from '../ports/realtime-voice.ts';
import {
  defaultVoiceLiveVoice,
  voiceLiveVoices,
  type VoiceLiveAccount,
  type VoiceLiveCallState,
  type VoiceLiveEvent,
  type VoiceLiveStatus,
  type VoiceLiveVoice,
} from '../shared/voice-live.ts';
import { amountPieces, speakAmounts } from './amounts.ts';
import { events, voiceLive, type ServerEvent } from './events.ts';
import { plainSpeechText } from './speech-text.ts';
import type { AwaitTurn, ReadTurn, TurnOutcome, TurnSnapshot } from './turn-wait.ts';
import { voiceLiveInstructions } from './voice-live-prompt.ts';

const routeOptions = { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } };
const longReplyBytes = 600;
const progressGapMs = 8000;
const progressWords = 25;
const answerWords = 60;
const titleChars = 200;
const questionChars = 800;
const chatDetail = 'El detalle completo está en el chat.';
const approvalLine = 'Necesito que apruebes en el chat.';
const openTaskStatuses = ['queued', 'running'];
const settledStatuses = ['succeeded', 'failed', 'cancelled'];

const acknowledgements = [
  'Va, déjame ver.',
  'Dame un segundo, lo reviso.',
  'Claro, bip, lo busco.',
  'Entendido, ya estoy en eso.',
  'Va, dame un momento.',
];

const pleasantries: Array<{ line: string; phrases: string[] }> = [
  {
    line: '¡Aquí estoy! Dime en qué te ayudo.',
    phrases: [
      'hola',
      'hola linkoo',
      'hey',
      'hey linkoo',
      'buenas',
      'buenos dias',
      'buenas tardes',
      'buenas noches',
      'hello',
      'hi',
    ],
  },
  {
    line: '¡Nos vemos! Bip.',
    phrases: [
      'adios',
      'adios linkoo',
      'bye',
      'bye bye',
      'ok bye',
      'okay bye',
      'chao',
      'chau',
      'hasta luego',
      'hasta pronto',
      'nos vemos',
      'hasta la vista',
    ],
  },
  {
    line: '¡Con gusto! Bip.',
    phrases: [
      'gracias',
      'muchas gracias',
      'mil gracias',
      'gracias linkoo',
      'ok gracias',
      'vale gracias',
      'thanks',
      'thank you',
    ],
  },
];

function normalized(text: string) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function pleasantryReply(text: string) {
  const phrase = normalized(text);
  return pleasantries.find((entry) => entry.phrases.includes(phrase))?.line;
}

export function spokenResult(outcome: TurnOutcome) {
  if (outcome.kind === 'final') {
    if (outcome.spoken)
      return 'El usuario ya escuchó esa respuesta. Cierra con una frase muy corta.';
    const text = spokenLine(outcome.text);
    if (!text) return 'Listo. Los detalles quedaron en el chat.';
    return spokenAnswer(text);
  }
  if (outcome.kind === 'approval') {
    const title = within(spokenLine(outcome.title), titleChars);
    return `Linkoo necesita aprobación${title ? ` para: ${title}` : ''}. Dile al usuario brevemente qué quiere hacer Linkoo y pídele que toque el botón Aprobar en la pantalla. No apruebes ni confirmes nada por voz.`;
  }
  if (outcome.kind === 'question') {
    const options = outcome.choices
      .map((choice) => plainSpeechText(choice).replace(/\s+/g, ' '))
      .filter(Boolean);
    const lines = speakAmounts([plainSpeechText(outcome.text), ...options].join('\n')).split('\n');
    const choices = lines.splice(lines.length - options.length);
    const question = within(lines.join(' ').replace(/\s+/g, ' '), questionChars);
    return `Linkoo tiene una pregunta para el usuario: ${question}${choices.length ? ` Opciones: ${choices.join(', ')}.` : ''} Léesela y espera su respuesta.`;
  }
  if (outcome.kind === 'absorbed')
    return 'La petición se unió a otra en el chat. Dile al usuario que la respuesta aparecerá ahí.';
  if (outcome.kind === 'failed')
    return 'No se pudo completar eso. Dile al usuario con una frase corta que revise el chat.';
  return 'La llamada se detuvo antes de terminar. La petición sigue en el chat.';
}

const spokenLine = (text: string) => speakAmounts(plainSpeechText(text)).replace(/\s+/g, ' ');

const wordCount = (text: string) => text.split(' ').length;

function fitting(text: string, limit: number, size: (text: string) => number) {
  let fits = '';
  for (const piece of amountPieces(text)) {
    const next = fits ? `${fits} ${piece}` : piece;
    if (size(next) > limit) break;
    fits = next;
  }
  return fits;
}

const within = (text: string, limit: number) =>
  text.length <= limit
    ? text
    : fitting(text, limit, ({ length }) => length) || text.slice(0, limit);

function firstWords(text: string, limit: number) {
  const start = fitting(text.split(' ', limit * 2).join(' '), limit, wordCount);
  return start && `${start.replace(/[.,;:]+$/, '')}.`;
}

function spokenAnswer(text: string) {
  if (Buffer.byteLength(text) <= longReplyBytes) return text;
  const picked: string[] = [];
  let count = 0;
  for (const sentence of text.split(/(?<=[.!?…])\s+/)) {
    const length = wordCount(sentence);
    if (count + length > answerWords) {
      if (!picked.length) picked.push(firstWords(sentence, answerWords));
      break;
    }
    picked.push(sentence);
    count += length;
  }
  return [...picked, chatDetail].filter(Boolean).join(' ');
}

function shorten(text: string) {
  const line = spokenLine(text);
  return wordCount(line) > progressWords ? firstWords(line, progressWords) : line;
}

function messageId(sessionId: string, callId: string) {
  const hash = createHash('sha256').update(`voice-live:${sessionId}:${callId}`).digest('hex');
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

export interface VoiceLiveSubmission {
  channel: 'web';
  displayText: string;
  sourceId: string;
  clientMessageId: string;
  stopSignal: AbortSignal;
}

export interface VoiceLiveDependencies {
  ownerId: string;
  enabled: boolean;
  provider?: RealtimeVoiceProvider;
  preferences: {
    get(): Promise<{ liveVoice: VoiceLiveVoice | null }>;
    update(patch: { liveVoice: VoiceLiveVoice }): Promise<unknown>;
  };
  submit(text: string, submission: VoiceLiveSubmission): Promise<{ turnId: string }>;
  stopSignal(): AbortSignal;
  awaitTurn: AwaitTurn;
  readTurn?: ReadTurn;
  log?(event: string, detail?: Record<string, unknown>): void;
  maxCallMs?: number;
  idleMs?: number;
  progressGapMs?: number;
  taskWaitMs?: number;
}

interface ActiveCall {
  id: string;
  session?: RealtimeVoiceSession;
  startedAt: number;
  controller: AbortController;
  delegating: boolean;
  closed: boolean;
  lastSpoken: number;
  spokenLines: Set<string>;
  speech: Array<{ text: string; final: boolean }>;
  pumping: boolean;
  owned: Set<string>;
  related: Set<string>;
  handled: Set<string>;
  pendingTasks: Set<string>;
  lates: Promise<unknown>;
  unsubscribe?: () => void;
  taskTimer?: ReturnType<typeof setTimeout>;
  maxTimer?: ReturnType<typeof setTimeout>;
  idleTimer?: ReturnType<typeof setTimeout>;
}

export function registerVoiceLive(app: FastifyInstance, deps: VoiceLiveDependencies) {
  const { ownerId } = deps;
  const provider = deps.enabled ? deps.provider : undefined;
  const maxCallMs = deps.maxCallMs ?? 30 * 60_000;
  const idleMs = deps.idleMs ?? 5 * 60_000;
  const gapMs = deps.progressGapMs ?? progressGapMs;
  const taskWaitMs = deps.taskWaitMs ?? 3 * 60_000;
  let accountState: VoiceLiveAccount['state'] = 'signed_out';
  let active: ActiveCall | undefined;
  let starting: Promise<unknown> = Promise.resolve();
  let acknowledgementIndex = 0;

  const emit = (event: VoiceLiveEvent) => voiceLive({ ownerId, event });

  async function account(): Promise<VoiceLiveAccount> {
    if (!provider?.available())
      return {
        state: 'unavailable',
        reason: deps.enabled ? 'Live voice is not available here.' : 'Live voice is turned off.',
      };
    try {
      const value = await provider.account();
      accountState = value.state;
      return value;
    } catch (error) {
      accountState = 'unavailable';
      return {
        state: 'unavailable',
        reason: error instanceof Error ? error.message : 'Live voice account check failed.',
      };
    }
  }

  async function status(known?: VoiceLiveAccount): Promise<VoiceLiveStatus> {
    const value = known ?? (await account());
    if (known) accountState = known.state;
    const saved = await deps.preferences.get();
    return {
      enabled: deps.enabled,
      ready: deps.enabled && value.state === 'ready',
      account: value,
      voice: saved.liveVoice ?? defaultVoiceLiveVoice,
      voices: voiceLiveVoices,
    };
  }

  function armIdle(call: ActiveCall) {
    clearTimeout(call.idleTimer);
    if (call.closed || call.delegating || call.pendingTasks.size) return;
    call.idleTimer = setTimeout(() => void stopCall(call, 'idle'), idleMs);
    call.idleTimer.unref();
  }

  function state(call: ActiveCall, value: VoiceLiveCallState) {
    if (!call.closed) emit({ sessionId: call.id, kind: 'state', state: value });
  }

  async function stopCall(call: ActiveCall, reason: string) {
    if (call.closed) return;
    call.closed = true;
    clearTimeout(call.maxTimer);
    clearTimeout(call.idleTimer);
    clearTimeout(call.taskTimer);
    call.unsubscribe?.();
    call.speech = [];
    call.pendingTasks.clear();
    call.controller.abort();
    if (active === call) active = undefined;
    deps.log?.('voice_live_stopped', { reason, durationMs: Date.now() - call.startedAt });
    emit({ sessionId: call.id, kind: 'state', state: 'closed' });
    emit({ sessionId: call.id, kind: 'closed', reason });
    await call.session?.stop().catch((error: unknown) =>
      deps.log?.('voice_live_stop_failed', {
        message: error instanceof Error ? error.message : String(error),
      }),
    );
  }

  async function say(call: ActiveCall, text: string) {
    if (call.closed || !call.session) return;
    call.lastSpoken = Date.now();
    await call.session.speak(text).catch((error: unknown) =>
      deps.log?.('voice_live_speak_failed', {
        message: error instanceof Error ? error.message : String(error),
      }),
    );
  }

  async function pump(call: ActiveCall) {
    if (call.pumping) return;
    call.pumping = true;
    try {
      for (let item = call.speech.shift(); item; item = call.speech.shift()) {
        if (call.closed) break;
        await say(call, item.text);
      }
    } finally {
      call.pumping = false;
    }
  }

  function enqueue(call: ActiveCall, text: string, final: boolean) {
    if (call.closed) return;
    call.speech.push({ text, final });
    void pump(call);
  }

  function dropProgress(call: ActiveCall) {
    call.speech = call.speech.filter((item) => item.final);
  }

  function progress(call: ActiveCall, text: string) {
    const line = shorten(text);
    if (!line || call.spokenLines.has(line) || Date.now() - call.lastSpoken < gapMs) return;
    call.spokenLines.add(line);
    enqueue(call, line, false);
  }

  function working(call: ActiveCall) {
    return call.delegating || call.pendingTasks.size > 0;
  }

  function release(call: ActiveCall, turnId: string) {
    if (!call.pendingTasks.delete(turnId) || call.pendingTasks.size) return;
    clearTimeout(call.taskTimer);
  }

  function adopt(call: ActiveCall, turn: TurnSnapshot) {
    for (const task of turn.tasks ?? []) {
      if (call.handled.has(task.id)) continue;
      call.related.add(task.id);
      if (openTaskStatuses.includes(task.status)) call.pendingTasks.add(task.id);
      else void late(call, task.id);
    }
    if (!call.pendingTasks.size) return;
    clearTimeout(call.taskTimer);
    call.taskTimer = setTimeout(() => {
      call.pendingTasks.clear();
      if (!call.delegating) state(call, 'listening');
      armIdle(call);
    }, taskWaitMs);
    call.taskTimer.unref();
  }

  async function late(call: ActiveCall, turnId: string) {
    if (call.closed || !deps.readTurn || call.owned.has(turnId) || call.handled.has(turnId)) return;
    const turn = await deps.readTurn(turnId);
    if (!turn || call.closed || call.owned.has(turnId) || call.handled.has(turnId)) return;
    if (!call.related.has(turnId) && !call.related.has(turn.parentTurnId ?? '')) return;
    call.related.add(turnId);
    const waitingApproval =
      Boolean(turn.approval) || (turn.status === 'waiting' && turn.waitingReason === 'approval');
    let line: string | undefined;
    if (waitingApproval) {
      if (call.handled.has(`approval:${turnId}`)) return;
      call.handled.add(`approval:${turnId}`);
      line = approvalLine;
    } else if (settledStatuses.includes(turn.status)) {
      call.handled.add(turnId);
      const web = (turn.channel ?? 'web') === 'web' && !turn.proactive;
      const last = turn.messages.at(-1);
      if (turn.status === 'succeeded' && web && last) {
        const text = spokenLine(last.text);
        if (text) line = spokenAnswer(text);
      }
    } else if (turn.status !== 'waiting') return;
    release(call, turnId);
    adopt(call, turn);
    if (line) {
      dropProgress(call);
      if (!working(call)) state(call, 'speaking');
      enqueue(call, line, true);
    } else if (!working(call)) state(call, 'listening');
    armIdle(call);
  }

  async function delegate(call: ActiveCall, delegation: RealtimeDelegation) {
    const request = delegation.request.trim();
    if (!request) return 'No se entendió nada. Pídele al usuario que lo repita.';
    const line = pleasantryReply(request);
    if (line) return line;
    if (call.delegating)
      return 'Todavía estoy con la petición anterior. Dile al usuario que espere un momento.';
    call.delegating = true;
    clearTimeout(call.idleTimer);
    state(call, 'working');
    const stopSignal = deps.stopSignal();
    let outcome: TurnOutcome | undefined;
    let turnId: string | undefined;
    try {
      acknowledgementIndex = (acknowledgementIndex + 1) % acknowledgements.length;
      enqueue(call, acknowledgements[acknowledgementIndex]!, false);
      const submitted = await deps.submit(request, {
        channel: 'web',
        displayText: request,
        sourceId: `voice-live:${call.id}:${delegation.callId}`,
        clientMessageId: messageId(call.id, delegation.callId),
        stopSignal,
      });
      turnId = submitted.turnId;
      call.owned.add(turnId);
      call.related.add(turnId);
      outcome = await deps.awaitTurn(ownerId, turnId, {
        signal: AbortSignal.any([delegation.signal, call.controller.signal]),
        onProgress: (text) => progress(call, text),
      });
    } catch (error) {
      deps.log?.('voice_live_delegation_failed', {
        message: error instanceof Error ? error.message : String(error),
      });
      outcome = { kind: 'failed', reason: 'The request could not be sent.' };
    } finally {
      call.delegating = false;
      dropProgress(call);
    }
    if (turnId && outcome.kind === 'final' && deps.readTurn) {
      const turn = await deps.readTurn(turnId).catch(() => undefined);
      if (turn && !call.closed) adopt(call, turn);
    }
    armIdle(call);
    state(
      call,
      outcome.kind === 'approval' ? 'waiting_approval' : working(call) ? 'working' : 'listening',
    );
    return spokenResult(outcome);
  }

  function handleEvent(call: ActiveCall, event: RealtimeVoiceEvent) {
    if (call.closed) return;
    if (event.type === 'closed') return void stopCall(call, event.reason);
    armIdle(call);
    if (event.type === 'error')
      return emit({ sessionId: call.id, kind: 'error', message: event.message });
    if (event.type === 'speech_started') return state(call, 'listening');
    if (event.final && event.text.trim()) {
      emit({ sessionId: call.id, kind: 'transcript', role: event.role, text: event.text });
      if (event.role === 'assistant' && !working(call)) state(call, 'speaking');
    }
  }

  async function start(sdp: string, voice: VoiceLiveVoice) {
    if (!provider)
      throw Object.assign(new Error('Live voice is not available.'), { statusCode: 400 });
    if (active) await stopCall(active, 'replaced');
    const call: ActiveCall = {
      id: '',
      startedAt: Date.now(),
      controller: new AbortController(),
      delegating: false,
      closed: false,
      lastSpoken: 0,
      spokenLines: new Set(),
      speech: [],
      pumping: false,
      owned: new Set(),
      related: new Set(),
      handled: new Set(),
      pendingTasks: new Set(),
      lates: Promise.resolve(),
    };
    const early: RealtimeVoiceEvent[] = [];
    active = call;
    try {
      call.session = await provider.start({
        sdpOffer: sdp,
        voice,
        instructions: voiceLiveInstructions,
        signal: call.controller.signal,
        delegate: (delegation) => delegate(call, delegation),
        onEvent: (event) => (call.id ? handleEvent(call, event) : early.push(event)),
      });
    } catch (error) {
      call.closed = true;
      if (active === call) active = undefined;
      throw error;
    }
    call.id = call.session.id;
    if (call.closed) {
      await call.session.stop().catch(() => {});
      throw Object.assign(new Error('The call ended before it started.'), { statusCode: 409 });
    }
    const listener = (event: ServerEvent) => {
      if (event.type !== 'turnSettled' || event.ownerId !== ownerId) return;
      call.lates = call.lates
        .then(() => late(call, event.turnId))
        .catch((error: unknown) =>
          deps.log?.('voice_live_late_failed', {
            message: error instanceof Error ? error.message : String(error),
          }),
        );
    };
    events.on('event', listener);
    call.unsubscribe = () => events.off('event', listener);
    call.maxTimer = setTimeout(() => void stopCall(call, 'max_duration'), maxCallMs);
    call.maxTimer.unref();
    armIdle(call);
    deps.log?.('voice_live_started', { voice });
    state(call, 'listening');
    for (const event of early) handleEvent(call, event);
    return { sessionId: call.id, sdp: call.session.sdpAnswer };
  }

  app.get('/api/voice/live', async (_request, reply) => {
    reply.header('Cache-Control', 'no-store');
    return status();
  });
  app.post('/api/voice/live/account/sign-in', routeOptions, async () => {
    if (!provider?.available())
      throw Object.assign(new Error('Live voice is not available.'), { statusCode: 400 });
    return status(await provider.signIn());
  });
  app.post('/api/voice/live/account/cancel', routeOptions, async () => {
    await provider?.cancelSignIn();
    return status();
  });
  app.post('/api/voice/live/account/sign-out', routeOptions, async () => {
    if (active) await stopCall(active, 'signed_out');
    await provider?.signOut();
    accountState = 'signed_out';
    return status();
  });
  app.put('/api/voice/live/voice', routeOptions, async (request) => {
    const { voice } = z
      .object({ voice: z.enum(voiceLiveVoices) })
      .strict()
      .parse(request.body);
    await deps.preferences.update({ liveVoice: voice });
    return status();
  });
  app.post('/api/voice/live/start', { ...routeOptions, bodyLimit: 70 * 1024 }, async (request) => {
    const body = z
      .object({ sdp: z.string().min(1).max(60_000), voice: z.enum(voiceLiveVoices).optional() })
      .strict()
      .parse(request.body);
    if (!provider?.available())
      throw Object.assign(new Error('Live voice is not available.'), { statusCode: 400 });
    const current = await account();
    if (current.state !== 'ready')
      throw Object.assign(new Error('Sign in to live voice before starting a call.'), {
        statusCode: 400,
      });
    const voice = body.voice ?? (await deps.preferences.get()).liveVoice ?? defaultVoiceLiveVoice;
    const run = starting.then(() => start(body.sdp, voice));
    starting = run.catch(() => {});
    return run;
  });
  app.post('/api/voice/live/stop', routeOptions, async (request) => {
    const { sessionId } = z
      .object({ sessionId: z.string().min(1).max(200) })
      .strict()
      .parse(request.body);
    if (active?.id === sessionId) await stopCall(active, 'stopped');
    return { ok: true };
  });
  app.addHook('preClose', async () => {
    if (active) await stopCall(active, 'shutdown');
  });

  void account().catch(() => {});

  return {
    ready: () => deps.enabled && accountState === 'ready',
    close: async () => {
      if (active) await stopCall(active, 'shutdown');
      await provider?.close();
    },
  };
}
