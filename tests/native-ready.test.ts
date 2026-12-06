import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { signalNativeReady } from '../src/web/lib/native-ready.ts';

test('native ready waits for the startup skeleton to leave and the DOM to settle', async () => {
  const dom = new JSDOM('<div id="root"><p class="skeleton-note"></p></div>');
  const g = globalThis as Record<string, unknown>;
  g.MutationObserver = dom.window.MutationObserver;
  g.ResizeObserver = class {
    observe() {}
    disconnect() {}
  };
  g.requestAnimationFrame = (run: () => void) => setTimeout(run, 0);
  const root = dom.window.document.getElementById('root')!;
  const posted: unknown[] = [];
  signalNativeReady(root, (message) => posted.push(message));
  await new Promise((resolve) => setTimeout(resolve, 450));
  assert.deepEqual(posted, []);
  root.innerHTML = '<div class="chat-bottom"></div>';
  await new Promise((resolve) => setTimeout(resolve, 450));
  assert.deepEqual(posted, [{ type: 'ready' }]);
});
