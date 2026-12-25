type Item = Record<string, unknown>;

/** The outermost {…} that close, skipping braces inside strings; what a cut text leaves open does not hide the ones inside. */
function closed(text: string) {
  const spans: Array<[number, number]> = [];
  const open: number[] = [];
  let quoted = false;
  for (let at = 0; at < text.length; at++) {
    const code = text.charCodeAt(at);
    if (quoted) {
      if (code === 92) at++;
      else if (code === 34) quoted = false;
    } else if (code === 34) quoted = open.length > 0;
    else if (code === 123) open.push(at);
    else if (code === 125 && open.length) {
      const from = open.pop()!;
      while (spans.length && spans.at(-1)![0] > from) spans.pop();
      spans.push([from, at + 1]);
    }
  }
  return spans;
}

function* within(value: unknown, depth: number): Generator<Item> {
  if (typeof value === 'string') {
    if (depth < 4 && value.includes('{') && value.includes('"'))
      yield* jsonObjects(value, depth + 1);
  } else if (Array.isArray(value)) for (const item of value) yield* within(item, depth);
  else if (value && typeof value === 'object') {
    yield value as Item;
    for (const item of Object.values(value)) yield* within(item, depth);
  }
}

/** Every object of a tool result, nested ones too, however deep the result wraps them as text. */
export function* jsonObjects(text: string, depth = 0): Generator<Item> {
  let rest = '';
  let from = 0;
  for (const [start, end] of closed(text)) {
    let value: unknown;
    try {
      value = JSON.parse(text.slice(start, end));
    } catch {
      if (text.slice(start, end).includes('\\"')) continue;
    }
    rest += `${text.slice(from, start)} `;
    from = end;
    if (value) yield* within(value, depth);
    else yield* jsonObjects(text.slice(start + 1, end - 1), depth);
  }
  rest += text.slice(from);
  if (depth < 4 && rest.includes('\\"'))
    yield* jsonObjects(rest.replace(/\\n/g, ' ').replace(/\\(["\\/])/g, '$1'), depth + 1);
}
