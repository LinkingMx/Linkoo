import { spawn as nodeSpawn, type ChildProcess } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { RealtimeVoiceError } from '../../ports/realtime-voice.ts';

export class RpcError extends Error {
  constructor(
    message: string,
    readonly code = -32603,
  ) {
    super(message);
  }
}

export interface AppServerOptions {
  command: string;
  codexHome: string;
  workRoot: string;
  env: Record<string, string | undefined>;
  spawn: typeof nodeSpawn;
  log: (event: string, detail?: Record<string, unknown>) => void;
  onNotification(method: string, params: any): void;
  onRequest(method: string, params: any): Promise<unknown>;
  onExit(reason: string): void;
}

type Pending = {
  method: string;
  resolve(value: any): void;
  reject(error: Error): void;
  timer: NodeJS.Timeout;
};

const requestTimeoutMs = 30_000;
const inheritedEnv = [
  'PATH',
  'LANG',
  'LC_ALL',
  'TMPDIR',
  'SSL_CERT_FILE',
  'SSL_CERT_DIR',
  'HTTP_PROXY',
  'HTTPS_PROXY',
  'NO_PROXY',
  'http_proxy',
  'https_proxy',
  'no_proxy',
];

export function createAppServer(options: AppServerOptions) {
  let child: ChildProcess | undefined;
  let ready: Promise<ChildProcess> | undefined;
  let handshaken = false;
  let failures = 0;
  let notBefore = 0;
  let missing = false;
  let nextId = 1;
  let tail = '';
  const pending = new Map<number, Pending>();

  function write(target: ChildProcess, message: Record<string, unknown>) {
    target.stdin?.write(`${JSON.stringify(message)}\n`);
  }

  function failPending(error: Error) {
    for (const entry of pending.values()) {
      clearTimeout(entry.timer);
      entry.reject(error);
    }
    pending.clear();
  }

  function gone(target: ChildProcess, reason: string) {
    if (child !== target) return;
    child = undefined;
    ready = undefined;
    if (!handshaken) {
      failures += 1;
      notBefore = Date.now() + Math.min(250 * 2 ** (failures - 1), 5000);
    }
    handshaken = false;
    options.log('exit', { reason });
    failPending(new RealtimeVoiceError(reason));
    options.onExit(reason);
  }

  async function answer(target: ChildProcess, id: unknown, method: string, params: unknown) {
    try {
      const result = await options.onRequest(method, params);
      write(target, { id, result });
    } catch (error) {
      const code = error instanceof RpcError ? error.code : -32603;
      const message = error instanceof Error ? error.message : String(error);
      write(target, { id, error: { code, message } });
    }
  }

  function receive(target: ChildProcess, line: string) {
    let message: any;
    try {
      message = JSON.parse(line);
    } catch {
      return;
    }
    if (!message || typeof message !== 'object') return;
    if (message.id !== undefined && typeof message.method === 'string') {
      void answer(target, message.id, message.method, message.params);
      return;
    }
    if (message.id !== undefined) {
      const entry = pending.get(message.id);
      if (!entry) return;
      pending.delete(message.id);
      clearTimeout(entry.timer);
      if (message.error) {
        const reason = message.error.message ?? JSON.stringify(message.error);
        entry.reject(new RealtimeVoiceError(`Codex ${entry.method} failed: ${reason}`));
      } else entry.resolve(message.result);
      return;
    }
    if (typeof message.method === 'string') options.onNotification(message.method, message.params);
  }

  function send(target: ChildProcess, method: string, params: unknown, signal?: AbortSignal) {
    return new Promise<any>((resolve, reject) => {
      const id = nextId++;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new RealtimeVoiceError(`Codex ${method} timed out.`, 504));
      }, requestTimeoutMs);
      timer.unref();
      pending.set(id, { method, resolve, reject, timer });
      if (signal) {
        const abort = () => {
          if (!pending.delete(id)) return;
          clearTimeout(timer);
          reject(new RealtimeVoiceError(`Codex ${method} was cancelled.`, 499));
        };
        if (signal.aborted) return abort();
        signal.addEventListener('abort', abort, { once: true });
      }
      write(target, { id, method, params });
    });
  }

  async function launch() {
    const wait = notBefore - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    await mkdir(options.codexHome, { recursive: true });
    await mkdir(options.workRoot, { recursive: true });
    const env: Record<string, string> = {};
    for (const key of inheritedEnv) {
      const value = options.env[key];
      if (value) env[key] = value;
    }
    env.CODEX_HOME = options.codexHome;
    env.HOME = options.codexHome;
    const target = options.spawn(options.command, ['app-server', '--listen', 'stdio://'], {
      cwd: options.workRoot,
      env,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    child = target;
    tail = '';
    let buffer = '';
    target.stdout?.setEncoding('utf8');
    target.stdout?.on('data', (chunk: string) => {
      buffer += chunk;
      let index = buffer.indexOf('\n');
      while (index >= 0) {
        const line = buffer.slice(0, index).trim();
        buffer = buffer.slice(index + 1);
        if (line) receive(target, line);
        index = buffer.indexOf('\n');
      }
    });
    target.stderr?.setEncoding('utf8');
    target.stderr?.on('data', (chunk: string) => {
      tail = (tail + chunk).slice(-300);
    });
    target.stdin?.on('error', () => {});
    target.on('error', (error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') missing = true;
      gone(target, `Codex could not start: ${error.message}`);
    });
    target.on('exit', (code, signal) => {
      const detail = tail.trim() ? `: ${tail.trim()}` : '';
      gone(target, `Codex app-server exited (${code ?? signal})${detail}`);
    });
    try {
      await send(target, 'initialize', {
        clientInfo: { name: 'linkoo', title: null, version: '1' },
        capabilities: { experimentalApi: true, requestAttestation: false },
      });
      write(target, { method: 'initialized' });
    } catch (error) {
      target.kill();
      throw error;
    }
    handshaken = true;
    failures = 0;
    options.log('ready');
    return target;
  }

  function ensure() {
    ready ??= launch().catch((error) => {
      ready = undefined;
      throw error;
    });
    return ready;
  }

  return {
    available: () => !missing,
    running: () => handshaken,
    async request(method: string, params: unknown, signal?: AbortSignal) {
      const target = await ensure();
      return send(target, method, params, signal);
    },
    close() {
      const target = child;
      if (!target) return;
      gone(target, 'Codex app-server was closed.');
      target.kill();
    },
  };
}
