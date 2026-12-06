const quietMs = 350;
const maxMs = 5000;

export function signalNativeReady(root: Element, post: (message: unknown) => void) {
  let done = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const finish = () => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    clearTimeout(limit);
    mutations.disconnect();
    sizes.disconnect();
    requestAnimationFrame(() => requestAnimationFrame(() => post({ type: 'ready' })));
  };
  const settle = () => {
    clearTimeout(timer);
    if (root.childElementCount && !root.querySelector('.skeleton-note'))
      timer = setTimeout(finish, quietMs);
  };
  const mutations = new MutationObserver(settle);
  const sizes = new ResizeObserver(settle);
  mutations.observe(root, { childList: true, subtree: true });
  sizes.observe(root);
  const limit = setTimeout(finish, maxMs);
  settle();
  return finish;
}
