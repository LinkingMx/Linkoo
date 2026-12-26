import { MessageRejectedError } from '../ports/agent.ts';
import { t } from '../shared/i18n.ts';
import { presentationText, type Presentation } from '../shared/presentation.ts';
import { jsonObjects } from './json-objects.ts';
import { isReading, numbers } from './read-figures.ts';
import { misplaced } from './receipt-figures.ts';

interface Receipt {
  folio: string;
  issued: boolean;
  /** The invoices a payment complement pays. */
  pays: string[];
  note: boolean;
  total?: string;
  currency?: string;
  state?: string;
  balance?: string;
  unknown: boolean;
  digits: string;
  names: RegExp;
  figures: Set<number>;
}
interface Memory {
  receipts: Map<string, Receipt>;
  /** What the payment complements say was paid of each invoice. */
  paid: Map<string, Set<number>>;
  last: string[];
  core: Set<number>;
  elsewhere: Set<number>;
}
interface Part {
  text: string;
  folios: string[];
  found: string[];
  strong: boolean;
}

const maxThreads = 200;
const maxReceipts = 500;
const maxFigures = 20_000;
const remembered = new Map<string, Memory>();

function memoryOf(threadId: string) {
  const memory = remembered.get(threadId) ?? {
    receipts: new Map(),
    paid: new Map(),
    last: [],
    core: new Set(),
    elsewhere: new Set(),
  };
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

const decimal = /^-?\d+(?:\.\d+)?$/;
/** The amounts of a receipt; a payment complement has them inside, in its payments and the invoices they pay. */
const figuresOf = (value: unknown): number[] =>
  value && typeof value === 'object'
    ? Object.entries(value).flatMap(([name, item]) =>
        /^(?:id$|conteo|parcialidad)/.test(name) ? [] : figuresOf(item),
      )
    : decimal.test(String(value))
      ? [Math.round(Math.abs(Number(value)) * 100)]
      : [];
const objects = (value: unknown) =>
  (Array.isArray(value) ? value : []).filter(
    (item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object',
  );

const settled = '(?:pagad|cobrad|liquidad|saldad|cubiert)[oa]s?';
const adverbs =
  '(?:(?:ya|aún|todavía|no|como|totalmente|completamente|parcialmente|registrad[oa]|marcad[oa])\\s+)*';
const elsewhere =
  '(?:IVA|ISR|IEPS|impuestos?|renta|nómina|anticipo|saldos?|cuentas?|tarjeta|préstamo|pólizas?|taxe?s?|rent|payroll|balance|loan)';
const paying = `(?:pagan?|pagas|cobran?|cobras|liquidan?|liquidas)(?!\\p{L}|\\s+(?:(?:el|la|los|las|su|sus|tu|tus|un|una)\\s+)?${elsewhere}(?!\\p{L}))`;
const guess =
  '(?:al parecer|por lo visto|(?:me )?parece que|todo (?:parece )?(?:indicar?|apuntar?|apunta a) (?:a )?que|lo más (?:probable|seguro) es que|(?:muy )?probablemente|(?:muy )?posiblemente|seguramente|aparentemente|creo que)';
const claims = new RegExp(
  `${start}(?:${[
    `(?:est[áa]n?|estén?|fue(?:ron)?|qued(?:a|an|ó|aron)|siguen?|continúan?|aparecen?|figuran?|consta|es|son|sido|ya|no)\\s+${adverbs}${settled}`,
    'sin (?:(?:pagar|cobrar|liquidar|saldar)(?:se|te|la|lo|le|nos)*|pago)',
    'sin que (?:(?:ya|aún|todavía|te|se|la|lo|le|nos)\\s+)*(?:paguen?|cobren?|cobres|liquiden?)',
    `(?:no|nunca|ya|aún|todavía)\\s+(?:(?:te|se|le|nos)\\s+)?(?:la|lo|las|los)\\s+${paying}`,
    `(?:aún|todavía)\\s+no\\s+(?:(?:te|se|le|nos)\\s+)?${paying}|no\\s+(?:te|nos)\\s+${paying}`,
    'es que\\s+(?:(?:no|ya|aún|todavía|te|se|le|nos|la|lo)\\s+)+(?:paguen?|cobren?|cobres|liquiden?|hayan?\\s+(?:pagad|cobrad|liquidad)o)',
    '(?:(?:no|ya|aún|todavía)\\s+)+(?:(?:ha|has|han|hemos)\\s+)?recib(?:es|en?|imos|ido)\\s+(?:el|su|ese|este)\\s+(?:pago|cobro)',
    '(?<!mis )pendientes?(?!\\s+(?:de|por)\\s+(?!\\$|(?:su |el |la )?(?:pag|cobr|liquid|sald)))(?:\\s+(?:de|por)\\s+\\p{L}+)?',
    '(?<!(?:cuentas?|saldos?|documentos?|facturas|comprobantes|total) )por (?:cobrar|pagar|liquidar)',
    'impag[oa]s?|adeud\\p{L}+',
    'faltan?\\s+(?:(?:que|por|te|le|nos|se|la|lo|su|el)\\s+)*(?:pag|cobr|liquid)\\p{L}*',
    '(?:pag|cobr|liquid)(?:aste|amos)',
    'saldo de (?:la|el) (?:factura|nota|comprobante|\\p{L}{1,10}[-–]?\\d)|(?:parte|incluid[oa]|entra|está) (?:del|en el|de ese|en ese) saldo',
    '(?:(?:se|te|nos|le)\\s+)+(?:las?\\s+)?deben?',
    `(?:(?:la|lo|las|los|te|se|le|nos|ha|has|han|hemos|haya|hayan)\\s+)+(?:ya\\s+)?(?:${settled}|(?:pag|liquid|cobr)(?:ó|aron|aste|amos))`,
    '(?:está|están|sigue|siguen|lleva[^,;.]{0,20})\\s+(?:ya\\s+)?vencid[oa]s?',
    '(?:recibi(?:ste|ó|mos)|recibieron) (?:el|su) (?:pago|cobro)',
    '(?:pago|cobro) (?:ya )?(?:está|fue|quedó) (?:registrad|aplicad|recibid|hech)o',
    '(?:is|was|are|been|still|already|remains?|not)\\s+(?:(?:not|yet|been|fully|still|already)\\s+)*(?:paid|outstanding|overdue|settled|owed)',
    'unpaid|(?:still|payment)\\s+pending|pending\\s+(?:payment|collection)|awaiting payment',
  ].join(
    '|',
  )})(?![\\p{L}\\d])|(?:^|:\\s*|[,;·|(—]\\s*|(?<=(?<!\\p{L})(?:como|por)\\s))${settled}(?![\\p{L}\\d])`,
  'iu',
);
const everyClaim = new RegExp(claims.source, 'giu');
const owing = '(?:pendientes?|impag[oa]s?|(?:sin|por) (?:pagar|cobrar))';
const neither = new RegExp(
  `${start}(?:no|tampoco|ni)\\s[^.;:\\n]{0,90}?(?:${settled}[^.;:\\n]{0,20}\\sni\\s[^.;:\\n]{0,20}?${owing}|${owing}[^.;:\\n]{0,20}\\sni\\s[^.;:\\n]{0,20}?${settled})(?![\\p{L}\\d])`,
  'giu',
);
/** Not marked as paid says what the system shows, never that it is owed. */
const unmarked = new RegExp(
  `${start}(?:no|tampoco|ni)\\s+(?:(?:est[áa]|estén?|(?:se\\s+)?(?:aparece|figura|consta|viene|sale|muestra|ve))n?\\s+)?(?:(?:marcad|registrad|señalad|clasificad|catalogad|reportad|considerad)[oa]s?\\s+)?como\\s+(?:${settled}|${owing})(?![\\p{L}\\d])`,
  'giu',
);
const deducted =
  /(?<!\p{L})(?:descuent|descont|rest|disminuy|reduc|baj|compens|aplic)\p{L}*\s+(?:(?:en\s+)?[*$\d][*$\d.,]*(?:\s+(?:mxn|pesos))?[*]*\s+)?(?:(?:de|del|a|en|contra)\s+)?(?:lo|el total)\s+que\s+(?:(?:el|la|ese|esa|tu|su)\s+(?:cliente|proveedor|empresa)\s+)?(?:(?:se|te|nos|le)\s+)+deben?(?!\p{L})/giu;
const conclusion =
  /:|(?<!\p{L})(?:así que|por (?:lo )?tanto|por eso|por ende|porque|(?:ya|puesto) que|de modo que|sino|entonces|o sea|es decir|en realidad|so|because|therefore|hence)(?!\p{L})/iu;
const hedged = word(
  [
    'si|cu[áa]l(?:es)?|cuando|en cuanto|una vez|hasta que|podr[íi]an?|puede (?:estar|que)|whether|if|which|when|may|might',
    'qu[ée] (?:facturas|comprobantes|notas|documentos)',
    '(?:no|tampoco|nada) (?:lo |la )?(?:significa|quiere decir|prueba|implica|demuestra|confirma|garantiza|equivale|es lo mismo|indica|dice)',
    '(?:no|tampoco|ni|nada) (?:(?:la|lo|las|los|le|te|me|se) )*(?:vuelve|hace|convierte|deja|pone)n?(?: en| que| una? \\p{L}+)?\\s*$',
    '(?:no|tampoco|ni) bastan? para (?!\\p{L}+ que)[^,;:]{0,40}$',
    '(?:no|tampoco) (?:(?:la|lo|las|los|se) )*(?:marca|registra|señala|clasifica|cataloga|reporta|considera|da|(?:puedo|puede) (?:dar|marcar))n?(?!\\p{L})[^,;:]{0,80}(?:como|por)\\s*$',
    "(?:no|tampoco|sin|nadie|cannot|can't)(?!\\p{L})[^.;:]{0,40}(?:decir|afirmar|asegurar|confirmar|say|confirm)(?:te|le|lo)* (?:que|that)",
    'no (?:hay|tengo|existe) (?:certeza|seguridad)|(?:tampoco|ni) que',
    "(?:does(?:n't| not)) (?:mark|list|show)(?!\\p{L})[^,;:]{0,80}(?:as)\\s*$",
    '(?:me )?(?:dices|dijiste|comentas|comentaste|indicas)',
    "does(?:n't| not) (?:mean|prove|say)",
  ].join('|'),
);
const admits = word(
  [
    'no (?:se |lo |te |me )?(?:sabe|sé|dice|indica|trae|muestra|especifica|aclara|informa|puede|puedo|consta|viene|permite|distingue)[^.;\\n]{0,90}(?:pag|cobr|pendiente|liquid)\\p{L}*',
    '(?:pag|cobr)\\p{L}*[^.;\\n]{0,40}no (?:se sabe|lo sé|lo dice)',
    'no (?:lo )?(?:significa|quiere decir|prueba|demuestra|confirma)',
    neither.source,
    "(?:not known|unknown|does(?:n't| not) say)[^.;\\n]{0,60}(?:paid|payment|owed)",
  ].join('|'),
);
const tells = word(
  [
    'no (?:se |lo |la |te |me )?(?:sabe|sé|dice|indica|aclara|puede|puedo|confirma|permite)n?(?!\\p{L})[^.;\\n]{0,90}(?<!\\p{L})(?:si|que|cuál)(?!\\p{L})[^;\\n]{0,160}(?:pag|cobr|pendiente|liquid)\\p{L}*',
    "(?:not known|unknown|cannot say|does(?:n't| not) say)[^.;\\n]{0,90}(?:paid|payment|owed)",
  ].join('|'),
);
const unanswered = /^[\s*_]*(?:no (?:se sabe|lo sé)|it is not known)[\s*_]*(?:[.,:;]|$)/iu;
const absent =
  /(?<![\p{L}\d])(?:no (?:hay|aparecen?|existen?|encontr\p{L}+|veo|tienen?|consta|se (?:encontr|registr|v)\p{L}*)(?![\p{L}\d])[^.;\n]{0,80}(?:pagos?|cobros?|complementos?|abonos?)|sin (?:registro|evidencia|constancia|complemento|comprobante)s? de (?:pago|cobro)|no (?:record|sign) of (?:a |any )?payment)(?![\p{L}\d])/iu;
const matched = /coincid|cuadra con|mism[oa] (?:monto|importe)|match(?:es)? the/iu;
const balance = /saldo|tramo|vencid|antigüedad|coincidencia|monto y plazo|balance|bucket/iu;
const elliptic = new RegExp(
  `^[\\s\\-•,;·(—\\d.)]*(?:(?:pero|y|e|aunque|así que|por eso|por lo tanto|entonces|que|ya|aún|todavía|no|sí|también|además|hoy|ahora|actualmente|${guess}|hasta (?:hoy|ahora)|but|and|so|yes|still)[\\s,.:]+)*(?:${[
    'est[áa]n?|estén?|sigue|queda|quedó|continúa|permanece|aparece|figura|consta|tiene|fue|ha|es',
    '(?:(?:se|te|nos|le|la|lo)\\s+)+(?:ha|han|pag|cobr|liquid|deb)\\p{L}*',
    `(?:has|hemos|recib)\\p{L}*|${paying}`,
    'pendiente|sin|por|pagad|cobrad|liquidad|impag|vencid|coincid|(?:la|una) coincidencia',
    '(?:el|su|la|esta|esa|dicha|ese|este) (?:pago|cobro|saldo|importe|monto|estado|factura|comprobante|nota|cfdi)',
    '(?:estado|estatus|situación|pago|cobro|payment|status)[^:,;.]{0,20}:',
    '(?:it|this|the (?:invoice|payment))|is|was|not|unpaid|paid|pending',
  ].join('|')})(?!\\p{L}{3})`,
  'iu',
);
const itself =
  /(?<!\p{L})(?:la|lo)\s+(?:ha|han|(?:pag|liquid|cobr)(?!ad[oa]s?(?!\p{L}))|(?:marca|registra|señala|clasifica|cataloga|reporta|considera|da)n?(?!\p{L}))/iu;
const reported =
  /(?<!\p{L})(?:si|que)\s+(?:ya\s+|aún\s+|todavía\s+|no\s+)*(?:est[áaeé]n?|sig[ua][ea]?n?|fue|quedó)(?!\p{L})/iu;
const others =
  /(?<!\p{L})(?:clientes?|proveedor(?:es)?|empresa|cuentas|customer|supplier)(?!\p{L})|\[tercero-/iu;
const aside = word(elsewhere);
const asking = word(
  '(?:pag|cobr|liquid|pendiente|deb|paid|owe|payment|settled|outstanding)\\p{L}*',
);
const pointing = word(
  '(?:es[ae]|est[ae]|la|el|dich[ao]|mi|su|this|that|the) (?:factura|nota|comprobante|cfdi|invoice|receipt)|[eé]s[ae] (?:ya|no|está|sigue|se|me)|(?:la|lo) (?:pag|cobr|liquid)\\p{L}*',
);
const answered = new RegExp(
  `^[\\s*_¡]*(?:${guess}[\\s,]+)?(?:no|sí|aún no|todavía no|ya|sí,? ya|yes|not yet)(?:[\\s*_]*[,.!:;]+[\\s*_]*|\\s*$)`,
  'iu',
);
const foreign =
  /(?<![\p{L}\d[-])(?!(?:UTC|GMT|ISR|IVA|IEPS|PUE|PPD|RFC)(?!\p{L}))\p{Lu}{1,10}[-–]?\d{1,12}(?![\p{L}\d])/u;
const amounts = /\d[\d,]*\.\d{2}(?!\d)/g;
const cents = (amount: string) => Math.round(Number(amount.replaceAll(',', '')) * 100);
const paidWord = `(?:${settled}|(?:pag|cobr|liquid|abon)(?:ó|aron|aste|amos))`;
const owedWord = `(?:pendientes?|saldos?|(?:por|sin) (?:pagar|cobrar|liquidar)|falt\\p{L}+|adeud\\p{L}+|deben?|restan?|restantes?|quedan?(?!\\s+${settled}))`;
const role = new RegExp(
  `${start}(?:(?<paid>${paidWord})|(?:no|nunca|tampoco)\\s+(?:\\p{L}+\\s+){0,3}?${paidWord}|${owedWord})(?!\\p{L})`,
  'giu',
);
const negated = new RegExp(
  `${start}(?:no|ni|nunca|tampoco|sin)\\s+(?:\\p{L}+\\s+){0,3}?${owedWord}(?!\\p{L})`,
  'iu',
);
const partly = word('en parte|parcial(?:mente)?|(?:una|la) parte');
const wholly = word('total(?:mente)?|complet(?:o|a|amente)|por completo');
const several = new RegExp(
  `${start}(?:${settled.replace('[oa]s?', 'as')}|est[ao]s|es[ao]s|dich[ao]s|amb[ao]s|las|tod[ao]s|también|tampoco|igual(?:mente)?|cada)(?!\\p{L})`,
  'iu',
);
const unclear = new RegExp(
  `${start}(?:${settled.replace('[oa]s?', '[oa]s')}|es[ae]|est[ae]|dich[ao]|(?:est[áa]|sigue|queda|aparece|figura|tiene|lleva)n|quedaron)(?!\\p{L})`,
  'iu',
);
const besides = word('otr[ao]s?|other');
const alike = word(
  'igual(?:mente)?|también|tampoco|además|mism[ao]s?|[ií]dem|asimismo|amb[ao]s|tod[ao]s|l[ao]s (?:dos|tres|cuatro|cinco|demás)|cada|also|too|same|both|all',
);
const stands =
  /\$\s?\d|(?<!\p{L})(?:es|son|está|están|hay|fue|tiene|emitid[oa]|vigente|resta|descuenta|incluye|suma|le debe|no \p{L}+|is|has|was)(?!\p{L})/iu;
const filler =
  /[\s*_,;:·(-]|(?<!\p{L})(?:las?|el|los|y|e|and|the|facturas?|notas?|comprobantes?|invoices?|de crédito|tanto|como)(?!\p{L})/giu;
/** What a list of receipts has besides their folios. */
const listed = new RegExp(
  `${filler.source}|(?<!\\p{L})(?:ni|o|u|or|nor|esas|estas|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|complementos?|\\d{1,3})(?!\\p{L})`,
  'giu',
);

const dangling = /(?:si|que|whether|if|that)$/iu;
const finite =
  /^[\s*_]*(?:est|fue|qued|sigu|contin|aparec|figur|consta|es |son |ya |la |lo |se |is |was )/iu;

const plain = (text: string) => text.replace(/[*_`~]/g, '');
const sentences = (line: string) =>
  line.split(/(?<=(?<!(?:^|[\s.])\p{Lu})[.!?…][*_»”")]*)(?=\s+[\p{Lu}¿¡*_«“"\d[(])/u);
const clauses = (sentence: string) =>
  sentence.split(/(?=[;,]\s|\s(?:y|e|pero|aunque|and|but)\s|\s[·—(]\s?)/u);

/** The first claim no doubt covers: each «así que» or colon starts over. */
function asserted(text: string, inherits: (before: string, claim: string) => boolean) {
  const blank = (whole: string) => ' '.repeat(whole.length);
  const own = text.replace(deducted, blank);
  const clause = own.replace(neither, blank).replace(unmarked, blank);
  let from = 0;
  let hedge = false;
  let last: RegExpExecArray | undefined;
  for (const claim of clause.matchAll(everyClaim)) {
    const between = clause.slice(from, claim.index);
    const fresh = conclusion.test(between) || claim[0].startsWith(':');
    hedge =
      hedged.test(between.split(conclusion).at(-1)!) ||
      (!fresh && (last ? hedge : inherits(between, claim[0])));
    last = claim;
    if (!hedge) return { claim, hedge };
    from = claim.index + claim[0].length;
  }
  return { claim: last, hedge: hedge || clause !== own };
}

/** Keeps «nobody knows whether it is paid» from reaching the owner as «paid» or «pending». */
export function createPaymentStates({ threadId }: { threadId: string }) {
  const memory = memoryOf(threadId);
  const drafts = new Map<string, string>();
  const stopped = new Set<string>();
  let asked = '';
  let warned = false;
  let corrected = false;
  let pictured = false;

  const known = () => [...memory.receipts.values()];
  const paidOf = (folio: string) => {
    const paid = memory.paid.get(folio) ?? new Set<number>();
    memory.paid.set(folio, paid);
    return paid;
  };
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
  /** The receipt a text is about: the only one it names, or the complement that pays all the others. */
  const mainOf = (folios: string[]) => {
    if (folios.length < 2) return folios[0];
    const complements = folios.filter((folio) => {
      const same = known().filter((receipt) => receipt.folio === folio);
      return (
        same.length === 1 &&
        folios.every((other) => other === folio || same[0]!.pays.includes(other))
      );
    });
    return complements.length === 1 ? complements[0] : undefined;
  };
  const subject = () => {
    const direct = named(asked);
    if (direct.length || foreign.test(asked)) return direct;
    return pointing.test(asked) && memory.last.length === 1 ? memory.last : [];
  };

  const settledState = (folio?: string) => {
    const same = known().filter((receipt) => receipt.folio === folio);
    return same.length === 1 && !same[0]!.unknown && same[0]!.state ? same[0] : undefined;
  };
  const complement = (folio: string) =>
    known().some((receipt) => receipt.folio === folio && receipt.pays.length > 0);
  const covers = (folios: string[]) => {
    const paid = known()
      .filter(({ folio }) => folios.includes(folio))
      .flatMap(({ pays }) => pays);
    return paid.length > 0 && folios.filter(doubtful).every((folio) => paid.includes(folio));
  };
  const leading = (text: string) => {
    const direct = subject();
    if (direct.length) return direct.length === 1 ? settledState(direct[0]) : undefined;
    if (foreign.test(asked)) return;
    const first = text
      .split('\n')
      .flatMap(sentences)
      .map((sentence) => named(plain(sentence)))
      .find((folios) => folios.length);
    return first?.length === 1 ? settledState(first[0]) : undefined;
  };
  const backs = (main: Receipt, clause: string, doubted: string[], later: boolean) => {
    if (several.test(clause) || negated.test(clause)) return false;
    const roles = [...clause.matchAll(role)];
    const told = [...clause.matchAll(amounts)];
    if (!roles.length) return false;
    if (!told.length) {
      const paid = roles.some(({ groups }) => groups?.paid);
      if (!later || doubted.length < 2 || !main.state || unclear.test(clause)) return false;
      if (/en parte/i.test(main.state))
        return (
          !wholly.test(clause) && (partly.test(clause) ? paid : !paid && /saldo/i.test(clause))
        );
      return !partly.test(clause) && /^pagado/i.test(main.state) === paid;
    }
    if (!main.total || !main.balance) return false;
    const total = cents(main.total);
    const balance = cents(main.balance);
    const theirs = known().filter(({ folio }) => doubted.includes(folio));
    const meant = told.map((amount) => {
      const near = roles
        .map((found) => ({
          paid: Boolean(found.groups?.paid),
          away: Math.max(
            found.index - amount.index - amount[0].length,
            amount.index - found.index - found[0].length,
          ),
        }))
        .sort((a, b) => a.away - b.away)[0]!;
      return { figure: cents(amount[0]), due: near.paid ? total - balance : balance };
    });
    return (
      meant.some(({ figure, due }) => figure === due) &&
      meant.every(
        ({ figure, due }) =>
          (figure === due || figure === total) &&
          !theirs.some(
            ({ folio, figures }) => figures.has(figure) || memory.paid.get(folio)?.has(figure),
          ),
      )
    );
  };

  const settles = (main: Receipt | undefined, sentence: string, doubted: string[]) => {
    if (alike.test(sentence)) return false;
    if (!claims.test(sentence) && sentence.search(role) < 0) return true;
    return main !== undefined && !named(sentence).length && backs(main, sentence, doubted, true);
  };

  const unnamed = (clause: string) =>
    known().reduce((rest, { names }) => rest.replace(names, ''), clause);
  const split = (sentence: string) => {
    const parts: string[] = [];
    let joined = '';
    for (const clause of clauses(sentence)) {
      const folios = named(plain(clause));
      const rest = folios.length ? unnamed(plain(clause)) : clause;
      if (folios.length && !rest.replace(filler, '')) {
        const before = parts.at(-1);
        if (!joined && before && !clause.startsWith(';') && claims.test(plain(before)))
          parts[parts.length - 1] += clause;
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
    let passing: string[] = [];
    let since = -1;
    let sentence = 0;
    const main = leading(text);
    const unsure = admits.test(plain(text));
    const asks = asking.test(asked) && carried.some(doubtful);
    return text.split('\n').map((raw, index) => {
      const row = /^\s*\|/.test(raw);
      const groups = row ? [raw.split(/(?<=\|)/)] : sentences(raw).map(split);
      const headed = heading && raw.trim() !== '';
      let open = false;
      let own = false;
      const lead = !index && !named(plain(raw)).length ? carried : [];
      const read = groups.map((group, place) => {
        let doubt = false;
        let waiting = false;
        let other = false;
        const whole = plain(group.join(''));
        const together = named(whole);
        sentence++;
        const listing =
          own &&
          covers(together) &&
          groups
            .slice(place + 1)
            .map((next) => plain(next.join('')))
            .every((next) => settles(main, next, together.filter(doubtful)));
        return group.map((piece, position): Part => {
          const clause = plain(piece);
          const folios = named(clause);
          if (folios.length) {
            carried = folios;
            since = sentence;
            passing =
              together.length > 1 &&
              (folios.length > 1 ||
                besides.test(whole) ||
                together.some((folio) => folio === main?.folio || complement(folio)))
                ? together.filter(doubtful)
                : [];
          } else if (foreign.test(clause)) carried = [];
          const follows =
            row ||
            elliptic.test(clause) ||
            itself.test(clause) ||
            (asks &&
              !index &&
              !place &&
              !/\d\.\d{2}(?!\d)/.test(group.join('')) &&
              claims.test(clause) &&
              !aside.test(clause)) ||
            (reported.test(clause) && !aside.test(clause) && !others.test(clause));
          if (folios.length) other = false;
          else if (!follows && aside.test(clause)) other = true;
          const about = folios.length
            ? folios
            : follows && (!other || matched.test(clause))
              ? carried
              : [];
          const doubted = about.filter(doubtful);
          const backed = (said: string) =>
            main !== undefined &&
            passing.length > 0 &&
            !(row ? together : folios).length &&
            doubted.length > 0 &&
            (since < sentence || together.includes(main.folio)) &&
            backs(main, said, passing, since < sentence);
          const unknown = backed(row ? whole : clause) ? [] : doubted;
          const { claim, hedge: covered } = asserted(clause, (before, words) => {
            // «no se sabe si F-104, F-105 y las tres notas están pagados»: one doubt, for the whole list.
            if (waiting && !unnamed(before).replace(listed, '')) return true;
            const link = /^[\s,;(·—]*(ni|o|or|nor)?\s*(?:como|por|que|as|that)?\s*$/iu.exec(before);
            return doubt && Boolean(link && (link[1] || waiting || !finite.test(words)));
          });
          const question = /\?[\s*_»”")]*$/.test(plain(group.at(-1)!));
          const hedge = question || covered;
          const told = clause.match(amounts)?.map((amount) => amount.replaceAll(',', '')) ?? [];
          const apart =
            told.length > 0 &&
            (others.test(clause) || (!folios.length && /saldo/i.test(clause))) &&
            !known().some(({ folio, total }) => about.includes(folio) && told.includes(total!));
          if (claim || covered || hedged.test(clause)) {
            doubt = hedge || (!claim && hedged.test(clause));
            waiting = !claim && dangling.test(unnamed(clause).replace(filler, ''));
          }
          const said = Boolean(claim) && !hedge && !apart;
          if (said && !folios.length && !unknown.length && /:[\s*_]*$/.test(plain(raw)))
            heading = true;
          if (said && clause.slice(claim!.index).includes(':')) {
            open = true;
            own = folios.length > 0 && !folios.some(doubtful);
          }
          const strong =
            unknown.length > 0 &&
            (said || (folios.length > 0 && !claim && ((open && !listing) || headed)));
          const weak =
            unknown.length > 0 &&
            !hedged.test(clause) &&
            !(since < sentence && backed(whole)) &&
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

  const facts = (folios: string[], text: string) => {
    const figures = ({ total, balance, currency = '' }: Receipt) =>
      [
        ...(total ? [`total ${total} ${currency}`.trim()] : []),
        ...(balance ? [`saldo pendiente ${balance} ${currency}`.trim()] : []),
        ...(total && balance
          ? [`paid ${((cents(total) - cents(balance)) / 100).toFixed(2)} ${currency}`.trim()]
          : []),
      ].join(', ');
    const doubts = known()
      .filter(({ folio, unknown }) => unknown && folios.includes(folio))
      .slice(0, 10)
      .map((receipt) => {
        const paying = known().filter(({ pays }) => pays.includes(receipt.folio));
        return [
          `${receipt.folio}: ${figures(receipt) || 'no total'}`,
          ...(paying.length
            ? [`payment complement ${paying.map(({ folio }) => folio).join(', ')} lists it`]
            : []),
        ].join(', ');
      });
    const mentioned = new Set([...subject(), ...named(plain(text))]);
    const settled = [...mentioned]
      .flatMap((folio) => settledState(folio) ?? [])
      .slice(0, 10)
      .map((receipt) =>
        [`${receipt.folio}: «${receipt.state}»`, figures(receipt)].filter(Boolean).join(', '),
      );
    return [
      ` What the lookup does say of ${doubts.length > 1 ? 'them' : 'it'}: ${doubts.join('; ')}.`,
      ...(settled.length
        ? [
            `The payment state of these is known, so state it as read and never call it unknown: ${settled.join('; ')}.`,
          ]
        : []),
    ].join(' ');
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
  const told = (text: string) => {
    const asks = asking.test(asked);
    let about = subject();
    return sentences(plain(text).replace(/\n+/g, '\n ')).flatMap((sentence, index) => {
      const folios = named(sentence);
      if (folios.length) about = folios;
      return tells.test(sentence) || (asks && !index && unanswered.test(sentence)) ? about : [];
    });
  };
  const clean = (text: string) => {
    const folios = offended(text);
    if (!folios.length) return text;
    const said = statement(folios);
    const { text: rest, paragraph } = strip(text);
    if (!rest || offended(rest).length) return said;
    const already = told(paragraph === 'first' ? rest.split(/\n\s*\n|\n(?=\s*[-•*|])/)[0]! : rest);
    if (folios.every((folio) => already.includes(folio))) return rest;
    return (paragraph === 'first' ? [said, rest] : [rest, said]).join('\n\n');
  };

  const learn = (figures: Set<number>, text: string) => {
    for (const figure of numbers(text)) figures.add(figure);
    for (const old of figures) {
      if (figures.size <= maxFigures) break;
      figures.delete(old);
    }
  };
  const strays = (text: string) =>
    memory.receipts.size && !pictured
      ? misplaced(
          plain(text).split('\n').flatMap(sentences),
          known().map((receipt) => ({
            ...receipt,
            figures: new Set([...receipt.figures, ...(memory.paid.get(receipt.folio) ?? [])]),
          })),
          memory,
        )
      : [];

  return {
    hear(text?: string | null) {
      asked = plain(text ?? '');
      learn(memory.elsewhere, asked);
    },
    heard: (text?: string | null) => learn(memory.elsewhere, plain(text ?? '')),
    recall(question: string, answer: string) {
      const text = plain(question);
      if (named(text).length || foreign.test(text)) return;
      const folios = named(plain(answer));
      const main = mainOf(folios);
      if (!main || folios.length === 1 || !/(?<!\p{L})(?:factura|invoice)/iu.test(text))
        return main;
      // «Esa factura», after a complement and the only one it pays.
      return folios.length === 2 ? folios.find((folio) => folio !== main) : undefined;
    },
    strays,
    picture() {
      pictured = true;
    },
    read(tool: string, text: string, params?: unknown) {
      const core = text.includes('solicitud_id') || text.includes('serie_folio');
      if (isReading(tool, params)) learn(core ? memory.core : memory.elsewhere, text);
      if (!/^(?:apps|codemode)$|^mcp__/.test(tool)) return;
      const seen = new Set<string>();
      for (const item of core ? jsonObjects(text) : []) {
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
          figures: new Set(figuresOf(item)),
          issued: direccion === 'emitidos',
          note: tipo === 'egreso',
          pays: objects(item.pagos)
            .flatMap(({ facturas }) => objects(facturas))
            .map(({ serie_folio }) => String(serie_folio)),
          ...(typeof item.total === 'string' ? { total: item.total } : {}),
          ...(typeof item.moneda === 'string' ? { currency: item.moneda } : {}),
          ...(typeof state === 'string' ? { state } : {}),
          ...(typeof item.saldo_pendiente === 'string' ? { balance: item.saldo_pendiente } : {}),
          unknown:
            estado === 'vigente' &&
            (tipo === 'ingreso' || tipo === 'egreso') &&
            (typeof state !== 'string' || /^no se sabe/i.test(state)),
        });
        seen.add(folio);
        for (const paid of objects(item.pagos).flatMap(({ facturas }) => objects(facturas)))
          if (typeof paid.serie_folio === 'string')
            for (const figure of figuresOf(paid)) paidOf(paid.serie_folio).add(figure);
      }
      for (const old of memory.receipts.keys()) {
        if (memory.receipts.size <= maxReceipts) break;
        memory.receipts.delete(old);
      }
      for (const old of memory.paid.keys()) {
        if (memory.paid.size <= maxReceipts) break;
        memory.paid.delete(old);
      }
      if (seen.size) memory.last = [...seen];
    },
    claims: (text: string) => offended(text).length > 0,
    clean,
    previews(streamId: string, chunk: string) {
      const text = (drafts.get(streamId) ?? '') + chunk;
      drafts.set(streamId, text);
      if (stopped.has(streamId)) return false;
      if (
        !(asking.test(asked) && subject().some(doubtful)) &&
        !offended(text).length &&
        !strays(text.replace(/[$€\s\d.,]+$/, '')).length
      )
        return true;
      stopped.add(streamId);
      return false;
    },
    review(
      text: string,
      presentation?: Presentation,
      { retry = false }: { retry?: boolean } = {},
    ): { text: string; presentation?: Presentation; blocked?: boolean } {
      const full = [text, presentation ? presentationText(presentation) : '']
        .filter(Boolean)
        .join('\n\n');
      const astray = strays(full);
      if (astray.length) {
        if (retry && !corrected) {
          corrected = true;
          throw new MessageRejectedError(
            'other_receipt_figure',
            `Not sent: ${astray.join(', ')} is not in the reading of the receipt this answer gives it for; another reading of this conversation has it. Copy each amount from the row of its own folio, or look that folio up again. Keep the rest of the answer, and do not mention this check.`,
          );
        }
        return {
          text: t(
            'An amount in my answer does not match the receipt I gave it for, so I left the answer out rather than give you a wrong figure. Should I look that receipt up again?',
          ),
          blocked: true,
        };
      }
      const folios = offended(full);
      if (folios.length && retry && !warned) {
        warned = true;
        throw new MessageRejectedError(
          'unknown_payment',
          `Not sent: no lookup says whether ${folios.join(', ')} is paid, so this answer cannot call it paid, pending, unpaid or still owed.${facts(folios, full)} An amount that matches a balance, or a payment complement that was not found, proves nothing. For ${folios.join(', ')}, answer that it is not known, that the lookup does not say it for certain, and that it can be checked in Linkoo ERP, in Facturación > Comprobantes, column “Pago”. The payment of a sale is in a complement the company issued (Emitidos); that of a purchase, in one it received (Recibidos). Write the folio beside each payment phrase. Keep the rest of the answer, and do not mention this check.`,
        );
      }
      const mentioned = named(plain(full));
      const main = mainOf(mentioned);
      if (mentioned.length) memory.last = main ? [main] : mentioned;
      return folios.length ? { text: clean(full) } : { text, presentation };
    },
  };
}
