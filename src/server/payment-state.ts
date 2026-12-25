import { MessageRejectedError } from '../ports/agent.ts';
import { t } from '../shared/i18n.ts';
import { presentationText, type Presentation } from '../shared/presentation.ts';

interface Receipt {
  folio: string;
  issued: boolean;
  note: boolean;
  total?: string;
  unknown: boolean;
  digits: string;
  names: RegExp;
}
interface Memory {
  receipts: Map<string, Receipt>;
  last: string[];
}
interface Part {
  text: string;
  folios: string[];
  found: string[];
  strong: boolean;
}

const maxThreads = 200;
const maxReceipts = 500;
const remembered = new Map<string, Memory>();

function memoryOf(threadId: string) {
  const memory = remembered.get(threadId) ?? { receipts: new Map(), last: [] };
  remembered.delete(threadId);
  remembered.set(threadId, memory);
  if (remembered.size > maxThreads) remembered.delete(remembered.keys().next().value!);
  return memory;
}

const start = '(?<![\\p{L}\\d])';
const end = '(?![\\p{L}\\d]|-\\d)';
const word = (body: string) => new RegExp(`${start}(?:${body})(?![\\p{L}\\d])`, 'iu');

function namesOf(folio: string) {
  const parts = folio.match(/\p{L}+|\d+/gu) ?? [];
  if (!parts.length) return;
  if (!/\p{L}/u.test(folio))
    return new RegExp(
      `(?<=(?:folio|facturas?|comprobantes?|notas?(?: de crédito)?|cfdi|n[uú]mero|no\\.|invoice|#)[\\s#«“"]*)${parts.join('[-–/._ ]?')}${end}`,
      'iu',
    );
  const spaced = parts.join(' ');
  return new RegExp(
    `${start}(?:${parts.map((part) => [...part].map((letter) => (letter.toLowerCase() === letter.toUpperCase() ? letter : `[${letter.toLowerCase()}${letter.toUpperCase()}]`)).join('')).join('[-–/._]?')}|${spaced})${end}`,
    'u',
  );
}

/** Core lists each receipt as a flat object, however deep the tool result wraps it. */
function* listed(text: string) {
  let value = text;
  for (let depth = 0; depth < 4; depth++) {
    for (const [item] of value.matchAll(/\{[^{}]*\}/g)) {
      if (!item.includes('"serie_folio"')) continue;
      try {
        yield JSON.parse(item) as Record<string, unknown>;
      } catch {}
    }
    if (!value.includes('\\"')) return;
    value = value.replace(/\\n/g, ' ').replace(/\\(["\\/])/g, '$1');
  }
}

const settled = '(?:pagad|cobrad|liquidad|saldad|cubiert)[oa]s?';
const adverbs =
  '(?:(?:ya|aún|todavía|no|como|totalmente|completamente|parcialmente|registrad[oa]|marcad[oa])\\s+)*';
const claims = new RegExp(
  `${start}(?:${[
    `(?:est[áa]n?|estén?|fue(?:ron)?|qued(?:a|an|ó|aron)|siguen?|continúan?|aparecen?|figuran?|consta|es|son|sido|ya|no)\\s+${adverbs}${settled}`,
    'sin (?:pagar|cobrar|liquidar|saldar|pago)',
    '(?<!mis )pendientes?(?!\\s+(?:de|por)\\s+(?!\\$|(?:su |el |la )?(?:pag|cobr|liquid|sald)))(?:\\s+(?:de|por)\\s+\\p{L}+)?',
    '(?<!(?:cuentas?|saldos?|documentos?|facturas|comprobantes|total) )por (?:cobrar|pagar|liquidar)',
    'impag[oa]s?|adeud\\p{L}+',
    'faltan?\\s+(?:(?:que|por|te|le|nos|se|la|lo|su|el)\\s+)*(?:pag|cobr|liquid)\\p{L}*',
    '(?:pag|cobr|liquid)(?:aste|amos)',
    'saldo de (?:la|el) (?:factura|nota|comprobante|\\p{L}{1,10}[-–]?\\d)|(?:parte|incluid[oa]|entra|está) (?:del|en el|de ese|en ese) saldo',
    '(?:(?:se|te|nos|le)\\s+)+deben?',
    `(?:(?:la|lo|las|los|te|se|le|nos|ha|han|haya|hayan)\\s+)+(?:ya\\s+)?(?:${settled}|(?:pag|liquid|cobr)(?:ó|aron|aste|amos))`,
    '(?:está|están|sigue|siguen|lleva[^,;.]{0,20})\\s+(?:ya\\s+)?vencid[oa]s?',
    '(?:recibi(?:ste|ó|mos)|recibieron) (?:el|su) (?:pago|cobro)',
    '(?:pago|cobro) (?:ya )?(?:está|fue|quedó) (?:registrad|aplicad|recibid|hech)o',
    '(?:is|was|are|been|still|already|remains?|not)\\s+(?:(?:not|yet|been|fully|still|already)\\s+)*(?:paid|outstanding|overdue|settled|owed)',
    'unpaid|(?:still|payment)\\s+pending|pending\\s+(?:payment|collection)|awaiting payment',
  ].join('|')})(?![\\p{L}\\d])|(?:^|:\\s*|[,;·|(—]\\s*)${settled}(?![\\p{L}\\d])`,
  'iu',
);
const hedged = word(
  [
    'si|cu[áa]l(?:es)?|cuando|en cuanto|una vez|hasta que|podr[íi]an?|puede (?:estar|que)|whether|if|which|when|may|might',
    'qu[ée] (?:facturas|comprobantes|notas|documentos)',
    'no (?:lo )?(?:significa|quiere decir|prueba|implica|demuestra|confirma|garantiza|equivale|es lo mismo|indica|dice)',
    '(?:decir|afirmar|asegurar|confirmar) que',
    '(?:me )?(?:dices|dijiste|comentas|comentaste|indicas)',
    "does(?:n't| not) (?:mean|prove|say)",
  ].join('|'),
);
const admits = word(
  [
    'no (?:se |lo |te |me )?(?:sabe|sé|dice|indica|trae|muestra|especifica|aclara|informa|puede|puedo|consta|viene|permite|distingue)[^.;\\n]{0,90}(?:pag|cobr|pendiente|liquid)\\p{L}*',
    '(?:pag|cobr)\\p{L}*[^.;\\n]{0,40}no (?:se sabe|lo sé|lo dice)',
    'no (?:lo )?(?:significa|quiere decir|prueba|demuestra|confirma)',
    "(?:not known|unknown|does(?:n't| not) say)[^.;\\n]{0,60}(?:paid|payment|owed)",
  ].join('|'),
);
const absent =
  /(?<![\p{L}\d])(?:no (?:hay|aparecen?|existen?|encontr\p{L}+|veo|tienen?|consta|se (?:encontr|registr|v)\p{L}*)(?![\p{L}\d])[^.;\n]{0,80}(?:pagos?|cobros?|complementos?|abonos?)|sin (?:registro|evidencia|constancia|complemento|comprobante)s? de (?:pago|cobro)|no (?:record|sign) of (?:a |any )?payment)(?![\p{L}\d])/iu;
const matched = /coincid|cuadra con|mism[oa] (?:monto|importe)|match(?:es)? the/iu;
const balance = /saldo|tramo|vencid|antigüedad|coincidencia|monto y plazo|balance|bucket/iu;
const elliptic = new RegExp(
  `^[\\s\\-•,;·(—\\d.)]*(?:(?:pero|y|e|aunque|así que|por eso|por lo tanto|entonces|que|ya|aún|todavía|no|sí|también|además|hoy|ahora|actualmente|al parecer|parece que|hasta (?:hoy|ahora)|but|and|so|yes|still)[\\s,.:]+)*(?:${[
    'est[áa]n?|estén?|sigue|queda|quedó|continúa|permanece|aparece|figura|consta|tiene|fue|ha|es',
    '(?:(?:se|te|nos|le|la|lo)\\s+)+(?:ha|han|pag|cobr|liquid|deb)\\p{L}*',
    'pendiente|sin|por|pagad|cobrad|liquidad|impag|vencid|coincid|(?:la|una) coincidencia',
    '(?:el|su|la|esta|esa|dicha|ese|este) (?:pago|cobro|saldo|importe|monto|estado|factura|comprobante|nota|cfdi)',
    '(?:estado|estatus|situación|pago|cobro|payment|status)[^:,;.]{0,20}:',
    '(?:it|this|the (?:invoice|payment))|is|was|not|unpaid|paid|pending',
  ].join('|')})(?!\\p{L}{3})`,
  'iu',
);
const itself = /(?<!\p{L})(?:la|lo)\s+(?:ha|han|pag|liquid|cobr)/iu;
const others =
  /(?<!\p{L})(?:clientes?|proveedor(?:es)?|empresa|cuentas|customer|supplier)(?!\p{L})|\[tercero-/iu;
const aside =
  /(?<!\p{L})(?:IVA|ISR|IEPS|impuestos?|renta|nómina|anticipo|saldos?|cuentas?|tarjeta|préstamo|pólizas?|taxe?s?|rent|payroll|balance|loan)(?!\p{L})/iu;
const asking = word(
  '(?:pag|cobr|liquid|pendiente|deb|paid|owe|payment|settled|outstanding)\\p{L}*',
);
const pointing = word(
  '(?:es[ae]|est[ae]|la|el|dich[ao]|mi|su|this|that|the) (?:factura|nota|comprobante|cfdi|invoice|receipt)|[eé]s[ae] (?:ya|no|está|sigue|se|me)|(?:la|lo) (?:pag|cobr|liquid)\\p{L}*',
);
const answered =
  /^[\s*_¡]*(?:no|sí|aún no|todavía no|ya|sí,? ya|yes|not yet)(?:[\s*_]*[,.!:;]+[\s*_]*|\s*$)/iu;
const foreign =
  /(?<![\p{L}\d[-])(?!(?:UTC|GMT|ISR|IVA|IEPS|PUE|PPD|RFC)(?!\p{L}))\p{Lu}{1,10}[-–]?\d{1,12}(?![\p{L}\d])/u;
const amounts = /\d[\d,]*\.\d{2}(?!\d)/g;
const stands =
  /\$\s?\d|(?<!\p{L})(?:es|son|está|están|hay|fue|tiene|emitid[oa]|vigente|resta|descuenta|incluye|suma|le debe|no \p{L}+|is|has|was)(?!\p{L})/iu;
const filler =
  /[\s*_,;:·(-]|(?<!\p{L})(?:las?|el|los|y|e|and|the|facturas?|notas?|comprobantes?|invoices?|de crédito|tanto|como)(?!\p{L})/giu;

const plain = (text: string) => text.replace(/[*_`~]/g, '');
const sentences = (line: string) =>
  line.split(/(?<=(?<!(?:^|[\s.])\p{Lu})[.!?…][*_»”")]*)(?=\s+[\p{Lu}¿¡*_«“"\d[(])/u);
const clauses = (sentence: string) =>
  sentence.split(/(?=[;,]\s|\s(?:y|e|pero|aunque|and|but)\s|\s[·—(]\s?)/u);

/** Keeps «nobody knows whether it is paid» from reaching the owner as «paid» or «pending». */
export function createPaymentStates({ threadId }: { threadId: string }) {
  const memory = memoryOf(threadId);
  const drafts = new Map<string, string>();
  const stopped = new Set<string>();
  let asked = '';
  let warned = false;

  const known = () => [...memory.receipts.values()];
  const doubtful = (folio: string) => {
    const same = known().filter((receipt) => receipt.folio === folio);
    return same.length > 0 && same.every((receipt) => receipt.unknown);
  };
  const named = (text: string) => [
    ...new Set(
      known()
        .filter((receipt) => text.includes(receipt.digits) && receipt.names.test(text))
        .map((receipt) => receipt.folio),
    ),
  ];
  const subject = () => {
    const direct = named(asked);
    if (direct.length || foreign.test(asked)) return direct;
    return pointing.test(asked) && memory.last.length === 1 ? memory.last : [];
  };

  const split = (sentence: string) => {
    const parts: string[] = [];
    let joined = '';
    for (const clause of clauses(sentence)) {
      const folios = named(plain(clause));
      const rest = folios.length
        ? known().reduce((text, { names }) => text.replace(names, ''), plain(clause))
        : clause;
      if (folios.length && !rest.replace(filler, '')) {
        const before = parts.at(-1);
        if (!joined && before && claims.test(plain(before))) parts[parts.length - 1] += clause;
        else joined += clause;
        continue;
      }
      parts.push(joined + clause);
      joined = '';
    }
    if (joined) parts.push(joined);
    return parts;
  };

  /** Reads the answer in order: a phrase without a folio speaks of the last receipt named. */
  const inspect = (text: string) => {
    let carried = subject();
    let heading = false;
    const unsure = admits.test(plain(text));
    const asks = asking.test(asked) && carried.some(doubtful);
    return text.split('\n').map((raw, index) => {
      const row = /^\s*\|/.test(raw);
      const groups = row ? [raw.split(/(?<=\|)/)] : sentences(raw).map(split);
      const headed = heading && raw.trim() !== '';
      let open = false;
      const lead = !index && !named(plain(raw)).length ? carried : [];
      const read = groups.map((group) => {
        let doubt = false;
        let other = false;
        return group.map((piece, position): Part => {
          const clause = plain(piece);
          const folios = named(clause);
          if (folios.length) carried = folios;
          else if (foreign.test(clause)) carried = [];
          const follows = row || elliptic.test(clause) || itself.test(clause);
          if (folios.length) other = false;
          else if (!follows && aside.test(clause)) other = true;
          const about = folios.length
            ? folios
            : follows && (!other || matched.test(clause))
              ? carried
              : [];
          const unknown = about.filter(doubtful);
          const claim = claims.exec(clause);
          const question = /\?[\s*_»”")]*$/.test(plain(group.at(-1)!));
          const before = claim ? clause.slice(0, claim.index) : clause;
          const bare = claim && /^[\s,;(·—]*(?:ni|o|or|nor)?\s*$/iu.test(before);
          const hedge = question || hedged.test(before) || Boolean(doubt && bare);
          const told = clause.match(amounts)?.map((amount) => amount.replaceAll(',', '')) ?? [];
          const apart =
            told.length > 0 &&
            (others.test(clause) || (!folios.length && /saldo/i.test(clause))) &&
            !known().some(({ folio, total }) => about.includes(folio) && told.includes(total!));
          if (claim || hedged.test(clause)) doubt = hedge || (!claim && hedged.test(clause));
          const said = Boolean(claim) && !hedge && !apart;
          if (said && !folios.length && !unknown.length && /:[\s*_]*$/.test(plain(raw)))
            heading = true;
          if (said && clause.slice(claim!.index).includes(':')) open = true;
          const strong =
            unknown.length > 0 && (said || (folios.length > 0 && !claim && (open || headed)));
          const weak =
            unknown.length > 0 &&
            !hedged.test(clause) &&
            (absent.test(clause) || (matched.test(clause) && balance.test(plain(group.join('')))));
          const yes =
            asks && !index && !position && answered.test(clause) && carried.some(doubtful);
          return {
            text: piece,
            folios,
            strong,
            found: strong || (weak && !unsure) ? unknown : yes && !unsure ? carried : [],
          };
        });
      });
      if (raw.trim() && !/^\s*(?:[-•*|]|\d+[.)])/.test(raw) && !/:[\s*_]*$/.test(plain(raw)))
        heading = false;
      return { raw, row, lead, parts: read };
    });
  };
  const offended = (text: string) => {
    const said = plain(text);
    if (
      ![claims, absent, matched, answered].some((pattern) => pattern.test(said)) ||
      !known().some((receipt) => receipt.unknown)
    )
      return [];
    const found = inspect(text).flatMap(({ parts }) => parts.flat().flatMap((part) => part.found));
    return [...new Set(found)].filter(doubtful);
  };

  const shorten = (piece: string) => {
    const kept = piece.replace(
      new RegExp(
        `(?:\\s*[,(—-]?\\s*(?:sigue|siguen|está|están|aún|todavía|ya|y|is|still)(?!\\p{L}))*\\s*${claims.source}\\)?`,
        'iu',
      ),
      '',
    );
    return kept !== piece &&
      /\d\.\d{2}(?!\d)/.test(kept) &&
      named(plain(kept)).length &&
      !/saldo/i.test(kept) &&
      !claims.test(plain(kept))
      ? kept
      : '';
  };
  const strip = (text: string) => {
    const lines: string[] = [];
    let first = -1;
    let heading = -1;
    for (const { raw, row, parts } of inspect(text)) {
      const bad = parts.flat().some((part) => part.found.length);
      const isHeading = /:[\s*_]*$/.test(plain(raw)) && claims.test(plain(raw));
      if (isHeading) heading = lines.length;
      if (bad && first < 0) first = lines.length;
      if (!bad) {
        lines.push(raw);
        continue;
      }
      if (row) {
        lines.push(
          parts[0]!
            .map(({ text: cell }) =>
              claims.test(plain(cell).replace('|', '')) ? ` ${t('Not known')} |` : cell,
            )
            .join(''),
        );
        continue;
      }
      if (heading >= 0 && lines[heading] && !parts.flat().some((p) => claims.test(plain(p.text)))) {
        lines[heading] = lines[heading]!.replace(
          new RegExp(`\\s*${claims.source}`, 'iu'),
          (_whole, offset: number) => (offset ? '' : t('Receipts')),
        );
        lines.push(raw);
        continue;
      }
      const kept = parts.map((group) => {
        if (!group.some((part) => part.found.length)) return group.map((p) => p.text).join('');
        const marker = /^\s*(?:[-•]\s+|\*\s+|\d+[.)]\s+)?/.exec(group[0]!.text)![0];
        let left = '';
        let dropped = false;
        for (const part of group) {
          const body = part.found.length ? shorten(part.text) : part.text;
          if (!body || (dropped && !stands.test(plain(body)))) dropped = true;
          else if (left || part === group[0] || part.folios.length) {
            left += body;
            dropped = false;
          }
        }
        left = left
          .slice(left.startsWith(marker) ? marker.length : 0)
          .replace(answered, '')
          .replace(/^[\s,;·—(]+(?:(?:y|e|pero|aunque|and|but)\s+)?/iu, '')
          .replace(/[\s,;:(·—]+$/u, '');
        left = left.replace(/\s*\(\s*\)/g, '');
        if (!stands.test(plain(left))) return '';
        if ((left.match(/\*\*/g)?.length ?? 0) % 2) left = left.replaceAll('**', '');
        const ending = /[.!?]$/.test(plain(left)) || !/[.;]\s*$/.test(plain(group.at(-1)!.text));
        return `${marker}${left[0]!.toUpperCase()}${left.slice(1)}${ending ? '' : '.'}`;
      });
      const line = kept.join('');
      if (/[\p{L}\d]/u.test(line)) lines.push(line.trimEnd());
    }
    const paragraph = lines.slice(0, Math.max(first, 0)).join('\n').trim() ? 'later' : 'first';
    return {
      text: lines
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim(),
      paragraph,
    };
  };

  const statement = (folios: string[]) => {
    const about = known().filter(({ folio, unknown }) => unknown && folios.includes(folio));
    const invoices = about.filter(({ note }) => !note);
    return [
      t(
        'It is not known whether this is paid or still owed: {documents}. The lookup does not say it for certain, and an amount that matches a balance does not prove it. Check it in Linkoo ERP, in Facturación > Comprobantes, column “Pago”.',
        { documents: folios.join(', ') },
      ),
      ...(invoices.some(({ issued }) => issued)
        ? [
            t(
              'For a sale, the payment is looked for in the payment complement your company issued (Emitidos).',
            ),
          ]
        : []),
      ...(invoices.some(({ issued }) => !issued)
        ? [
            t(
              'For a purchase, the payment is looked for in the payment complement the supplier sent (Recibidos).',
            ),
          ]
        : []),
    ].join(' ');
  };
  const clean = (text: string) => {
    const folios = offended(text);
    if (!folios.length) return text;
    const said = statement(folios);
    const { text: rest, paragraph } = strip(text);
    if (!rest || offended(rest).length) return said;
    return (paragraph === 'first' ? [said, rest] : [rest, said]).join('\n\n');
  };

  return {
    hear(text?: string | null) {
      asked = plain(text ?? '');
    },
    read(tool: string, text: string) {
      if (!/^(?:apps|codemode)$|^mcp__/.test(tool)) return;
      const seen = new Set<string>();
      for (const item of listed(text)) {
        const { serie_folio: folio, direccion, tipo, estado, estado_de_pago: state } = item;
        if (typeof folio !== 'string' || !/^(?:emitidos|recibidos)$/.test(String(direccion)))
          continue;
        const names = namesOf(folio);
        if (!names) continue;
        const key = `${direccion} ${item.id} ${folio}`;
        memory.receipts.delete(key);
        memory.receipts.set(key, {
          folio,
          names,
          digits: folio.match(/\d+/g)?.at(-1) ?? '',
          issued: direccion === 'emitidos',
          note: tipo === 'egreso',
          ...(typeof item.total === 'string' ? { total: item.total } : {}),
          unknown:
            estado === 'vigente' &&
            (tipo === 'ingreso' || tipo === 'egreso') &&
            (typeof state !== 'string' || /^no se sabe/i.test(state)),
        });
        seen.add(folio);
      }
      for (const old of memory.receipts.keys()) {
        if (memory.receipts.size <= maxReceipts) break;
        memory.receipts.delete(old);
      }
      if (seen.size) memory.last = [...seen];
    },
    claims: (text: string) => offended(text).length > 0,
    clean,
    previews(streamId: string, chunk: string) {
      const text = (drafts.get(streamId) ?? '') + chunk;
      drafts.set(streamId, text);
      if (stopped.has(streamId)) return false;
      if (!(asking.test(asked) && subject().some(doubtful)) && !offended(text).length) return true;
      stopped.add(streamId);
      return false;
    },
    review(
      text: string,
      presentation?: Presentation,
      { retry = false }: { retry?: boolean } = {},
    ): { text: string; presentation?: Presentation } {
      const full = [text, presentation ? presentationText(presentation) : '']
        .filter(Boolean)
        .join('\n\n');
      const folios = offended(full);
      if (folios.length && retry && !warned) {
        warned = true;
        throw new MessageRejectedError(
          'unknown_payment',
          `Not sent: no lookup says whether ${folios.join(', ')} is paid, so this answer cannot call it paid, pending, unpaid or still owed. An amount that matches a balance, or a payment complement that was not found, proves nothing. Answer that it is not known, that the lookup does not say it for certain, and that it can be checked in Linkoo ERP, in Facturación > Comprobantes, column “Pago”. The payment of a sale is in a complement the company issued (Emitidos); that of a purchase, in one it received (Recibidos). Keep the rest of the answer.`,
        );
      }
      const mentioned = named(plain(full));
      if (mentioned.length) memory.last = mentioned;
      return folios.length ? { text: clean(full) } : { text, presentation };
    },
  };
}
