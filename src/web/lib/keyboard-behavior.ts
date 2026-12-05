export const dragDismissDistance = 10;

const interactiveSelector =
  'a, button, input, textarea, select, label, summary, [contenteditable], [role="button"], [role="link"], [role="checkbox"], [role="switch"], [role="tab"], [role="menuitem"], [data-keep-keyboard]';

export function movedBeyond(
  start: { x: number; y: number },
  point: { x: number; y: number },
  distance = dragDismissDistance,
) {
  return Math.hypot(point.x - start.x, point.y - start.y) > distance;
}

export function interactiveTarget(target: EventTarget | null) {
  const element =
    target && 'closest' in target ? (target as Element) : (target as Node | null)?.parentElement;
  return Boolean(element?.closest?.(interactiveSelector));
}

export function dismissesKeyboard(
  start: { x: number; y: number },
  end: { x: number; y: number },
  target: EventTarget | null,
) {
  return movedBeyond(start, end) || !interactiveTarget(target);
}

export function composerFocused(active: Element | null) {
  return Boolean(active?.closest?.('.composer-editor'));
}
