const minRate = 40;
const streamingCatchUp = 0.9;
const finishedCatchUp = 0.35;
const wordLookahead = 14;

export function revealRate(backlog: number, finished: boolean) {
  return Math.max(minRate, backlog / (finished ? finishedCatchUp : streamingCatchUp));
}

export function snapToWord(text: string, length: number) {
  if (length >= text.length) return text.length;
  const limit = Math.min(text.length, length + wordLookahead);
  for (let index = Math.max(0, length); index < limit; index++)
    if (/\s/.test(text[index]!)) return index;
  return length;
}

export function advanceReveal(
  text: string,
  revealed: number,
  elapsedMs: number,
  finished: boolean,
) {
  const backlog = text.length - revealed;
  if (backlog <= 0) return text.length;
  const step = Math.max(1, Math.ceil((revealRate(backlog, finished) * elapsedMs) / 1000));
  return snapToWord(text, Math.min(text.length, revealed + step));
}

export function initialReveal(text: string) {
  return snapToWord(text, Math.min(text.length, 12));
}

export function isNewMessage(input: {
  since: number | null;
  createdAt: string;
  optimistic: boolean;
}) {
  if (input.optimistic) return true;
  if (input.since === null) return false;
  const created = Date.parse(input.createdAt);
  return Number.isFinite(created) && created > input.since;
}
