import { presentationSchema, presentationText, type Presentation } from '../shared/presentation.ts';
import { jsonObjects } from './json-objects.ts';

type Item = Record<string, unknown>;
type Side = 'por_cobrar' | 'por_pagar';

const maxKnown = 400;
const words = '(?<![\\p{L}\\d])';
const amount = '\\**\\$? ?\\d[\\d,]*\\.\\d\\d(?!\\d)\\**(?: ?MXN\\**)?';
/** «debe en total **$16,500.00**»: what may stand between the verb and its figure. */
const until =
  '(?::| (?:en total|un total de|actualmente|todavía|aún|hoy|cerca de|a la fecha|en pesos)){0,2} ';
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const figure = (text: string) => /\d[\d,]*\.\d\d/.exec(text)?.[0].replaceAll(',', '') ?? '';
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Who owes whom is what the balances of this turn say, not what the model makes of them:
 * a sentence that turns it round is written again with the same figure.
 */
export function createDebtDirection() {
  const figures = new Map<string, Set<Side>>();
  const parties = new Map<string, Set<Side>>();
  const companies = new Set<string>();
  const drafts = new Map<string, string>();
  const stopped = new Set<string>();

  const learn = (known: Map<string, Set<Side>>, name: unknown, side: Side) => {
    if (typeof name !== 'string' || !name || /^0+(?:\.0+)?$/.test(name)) return;
    if (known.size >= maxKnown && !known.has(name)) return;
    known.set(name, (known.get(name) ?? new Set()).add(side));
  };
  const only = (known: Map<string, Set<Side>>, name: string, side: Side) =>
    known.get(name)?.size === 1 && known.get(name)!.has(side);

  const fix = (text: string) => {
    if (!figures.size || !/deb|por (?:cobrar|pagar)/iu.test(text)) return text;
    const owed = (written: string, side: Side) => only(figures, figure(written), side);
    const company = `(?:(?:la|tu) empresa${[...companies].map((name) => `|(?:la )?\\**«?${escaped(name)}»?\\**`).join('')})`;
    /** Kept as it was at the start of a sentence: «La empresa…». */
    const at = (whole: string, index: number, said: string) =>
      /(?:^|[.!?\n] *(?:[-•] )?)$/.test(whole.slice(0, index)) ? capital(said) : said;

    for (const [party, sides] of parties) {
      if (sides.size !== 1 || !text.includes(party)) continue;
      const name = `(?<name>[*\`]*${escaped(party)}[*\`]*)`;
      if (sides.has('por_pagar'))
        // «[proveedor] le debe $16,500.00» → «a [proveedor] la empresa le debe $16,500.00»
        text = text.replace(
          new RegExp(
            `(?<lead>(?:${words}(?:el|al|tu|su|a|de|del|con) )?(?:(?:único )?proveedor )?)${name},? (?:(?:te|le|les|nos|me) )?deben?(?<to> a (?:${company}|ti|nosotros))?(?<middle>${until})(?<sum>${amount})(?<after> a (?:${company}|ti|nosotros))?`,
            'giu',
          ),
          (match, ...rest) => {
            const groups = rest.at(-1) as Record<string, string | undefined>;
            const lead = groups.lead!;
            if (/^(?:al?|del?|con) /i.test(lead) || !owed(groups.sum!, 'por_pagar')) return match;
            const to = /^el /i.test(lead) ? `al ${lead.slice(3)}` : `a ${lead}`;
            return at(
              rest.at(-2) as string,
              rest.at(-3) as number,
              `${to}${groups.name} la empresa le debe${groups.middle}${groups.sum}`,
            );
          },
        );
      else
        // «la empresa le debe $87,000.00 a [cliente]» → «[cliente] le debe a la empresa $87,000.00»
        for (const order of [
          `(?:(?:le|les) )?deb(?:e|es|emos)(?<middle>${until})(?<sum>${amount}) a(?:l cliente)? ${name}`,
          `(?:(?:le|les) )?deb(?:e|es|emos) a(?:l cliente)? ${name}(?<middle>${until})(?<sum>${amount})`,
        ])
          text = text.replace(
            new RegExp(`(?<=^|[.:;,\\n(-] *|${words}[ye] )(?:${company} |tú )?${order}`, 'giu'),
            (match, ...rest) => {
              const groups = rest.at(-1) as Record<string, string>;
              return owed(groups.sum!, 'por_cobrar')
                ? `${groups.name} le debe a la empresa${groups.middle}${groups.sum}`
                : match;
            },
          );
    }

    const clients = `(?:(?:tus|sus|los) clientes)`;
    const suppliers = `(?:(?:tus|sus|los) proveedores)`;
    const said = (pattern: string, side: Side, turned: string) => {
      text = text.replace(new RegExp(pattern, 'giu'), (match, ...rest) => {
        const { sum, middle = ' ' } = rest.at(-1) as Record<string, string>;
        return owed(sum!, side)
          ? at(rest.at(-2) as string, rest.at(-3) as number, `${turned}${middle}${sum}`)
          : match;
      });
    };
    // The others owe, with a figure that the company owes.
    said(
      `${words}(?:${clients}|${suppliers}) (?:te|le|nos|me) deben(?: a ${company})?(?<middle>${until})(?<sum>${amount})`,
      'por_pagar',
      'la empresa les debe a sus proveedores',
    );
    said(
      `${words}(?<!(?:clientes|proveedores)\\** )te deben(?<middle>${until})(?<sum>${amount})`,
      'por_pagar',
      'debes',
    );
    // The company owes, with a figure that its customers owe.
    for (const pattern of [
      `(?:${company} |${words})(?:les? )?deb(?:e|es|emos) a (?:${clients}|${suppliers})(?<middle>${until})(?<sum>${amount})`,
      `(?:${company} |${words})(?:les? )?deb(?:e|es|emos)(?<middle>${until})(?<sum>${amount}) a (?:${clients}|${suppliers})`,
      `${company} debe(?<middle>${until})(?<sum>${amount})(?! a )`,
    ])
      said(pattern, 'por_cobrar', 'los clientes le deben a la empresa');
    said(`${words}debes(?<middle>${until})(?<sum>${amount})(?! a )`, 'por_cobrar', 'te deben');

    // «$16,500.00 por cobrar», «Cuentas por pagar: $202,320.50»
    const label = (side: Side, wrong: string, right: string) => {
      text = text
        .replace(
          new RegExp(
            `(?<start>${words}${wrong === 'pagar' ? '(?:tienes?|cuentas|hay) [^.;,|\\n$]{0,40}' : ''})(?<sum>${amount}) por ${wrong}(?!\\p{L})`,
            'giu',
          ),
          (match, ...rest) => {
            const { start = '', sum } = rest.at(-1) as Record<string, string>;
            return owed(sum!, side) ? `${start}${sum} por ${right}` : match;
          },
        )
        .replace(
          new RegExp(
            `(?<start>${words}(?:(?:total|saldo|cuentas) )?por )${wrong}(?<middle>\\**:\\** ?| (?:es|son|es de|suman) )(?<sum>${amount})`,
            'giu',
          ),
          (match, ...rest) => {
            const { start, middle, sum } = rest.at(-1) as Record<string, string>;
            return owed(sum!, side) ? `${start}${right}${middle}${sum}` : match;
          },
        );
    };
    label('por_pagar', 'cobrar', 'pagar');
    label('por_cobrar', 'pagar', 'cobrar');
    return text;
  };

  /** In a card the name of a figure and the figure are two texts. */
  const named = (item: Item) => {
    const { label, value } = item;
    if (typeof label !== 'string' || typeof value !== 'string') return item;
    const sums = [...value.matchAll(/\d[\d,]*\.\d\d/g)];
    if (sums.length !== 1) return item;
    const swap = (side: Side, pairs: Array<[RegExp, string]>) =>
      only(figures, figure(value), side)
        ? pairs.reduce((text, [wrong, right]) => text.replace(wrong, right), label)
        : label;
    const payable = swap('por_pagar', [
      [/^((?:cuentas |total |saldo )?por) cobrar(?!\p{L})/iu, '$1 pagar'],
      [/^te deben(?!\p{L})/iu, 'Debes'],
    ]);
    const turned =
      payable !== label
        ? payable
        : swap('por_cobrar', [
            [/^((?:cuentas |total |saldo )?por) pagar(?!\p{L})/iu, '$1 cobrar'],
            [/^debes(?!\p{L})/iu, 'Te deben'],
          ]);
    return turned === label ? item : { ...item, label: turned };
  };
  const visit = (value: unknown): unknown => {
    if (typeof value === 'string') return fix(value);
    if (Array.isArray(value)) return value.map(visit);
    if (!value || typeof value !== 'object') return value;
    return named(
      Object.fromEntries(Object.entries(value).map(([name, inner]) => [name, visit(inner)])),
    );
  };

  return {
    read(tool: string, text: string) {
      if (!/^(?:apps|codemode)$|^mcp__/.test(tool) || !text.includes('quien_debe')) return;
      for (const item of jsonObjects(text)) {
        const { datos, alcance } = item as { datos?: Item; alcance?: Item };
        const side = datos?.direccion;
        if (!('solicitud_id' in item) || !datos || !('quien_debe' in datos)) continue;
        if (side !== 'por_cobrar' && side !== 'por_pagar') continue;
        const company = (alcance?.razon_social as Item | undefined)?.nombre;
        if (typeof company === 'string' && company.length > 2 && companies.size < 20)
          companies.add(company);
        learn(figures, datos.total, side);
        learn(parties, datos.tercero, side);
        for (const { importe } of (Array.isArray(datos.tramos) ? datos.tramos : []) as Item[])
          learn(figures, importe, side);
        for (const party of (Array.isArray(datos.terceros) ? datos.terceros : []) as Item[]) {
          learn(parties, party.tercero, side);
          learn(figures, party.total, side);
          learn(figures, party.vencido, side);
        }
      }
    },
    clean: fix,
    /** A sentence turned round is not shown while it is written. */
    previews(streamId: string, chunk: string) {
      const text = (drafts.get(streamId) ?? '') + chunk;
      drafts.set(streamId, text);
      if (stopped.has(streamId)) return false;
      if (fix(text) === text) return true;
      stopped.add(streamId);
      return false;
    },
    review(
      text: string,
      presentation?: Presentation,
    ): { text: string; presentation?: Presentation } {
      if (!presentation || !figures.size) return { text: fix(text), presentation };
      const turned = presentationSchema.safeParse(visit(presentation));
      // A few words more can be too long for the card: its lines go in the message.
      return turned.success
        ? { text: fix(text), presentation: turned.data }
        : { text: fix([text, presentationText(presentation)].filter(Boolean).join('\n\n')) };
    },
  };
}
