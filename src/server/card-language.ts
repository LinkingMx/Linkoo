import { MessageRejectedError } from '../ports/agent.ts';
import { presentationText, type Presentation } from '../shared/presentation.ts';

const notes = ['verdict', 'caption', 'note', 'asOf'] as const;
const names =
  /\p{Lu}[\p{L}\d'’.&-]*(?:(?: (?:of|and|the|for|in|on|at|by|to|with|from|&))* \p{Lu}[\p{L}\d'’.&-]*)+/gu;
const english =
  /(?<![\p{L}\d])(?:the|of|and|are|is|was|were|for|from|with|only|on|at|by|to|in|as|this|these|that|not|it|has|have|does)(?![\p{L}\d])/giu;
const spanish =
  /(?<![\p{L}\d])(?:el|la|los|las|del|de|en|es|son|para|por|con|que|y|se|al|un|una|lo|su|sus|hay|sin|solo|sólo|según|desde|hasta|esta|este|está|están)(?![\p{L}\d])/giu;

function weigh(text: string) {
  const prose = text.replace(names, ' ');
  return {
    english: prose.match(english)?.length ?? 0,
    spanish: prose.match(spanish)?.length ?? 0,
  };
}

export function englishNotes(text: string, presentation: Presentation) {
  const card: Record<string, unknown> = { ...presentation };
  const written = notes.flatMap((name) => {
    const value = card[name];
    return typeof value === 'string' ? [{ name, value }] : [];
  });
  const found = written.filter(({ value }) => {
    const said = weigh(value);
    return said.english > 1 && !said.spanish;
  });
  if (!found.length) return [];
  for (const { name } of found) delete card[name];
  const rest = weigh(`${text}\n${presentationText(card as Presentation)}`);
  return rest.spanish > 1 && rest.spanish > rest.english ? found.map(({ name }) => name) : [];
}

export function createCardLanguage() {
  let warned = false;
  return {
    review(text: string, presentation?: Presentation) {
      if (warned || !presentation) return;
      const found = englishNotes(text, presentation);
      if (!found.length) return;
      warned = true;
      throw new MessageRejectedError(
        'card_language',
        `Not sent: this answer is in Spanish and ${found.map((name) => `presentation.${name}`).join(' and ')} is in English. Send the same answer with that text in Mexican Spanish, keeping every figure, name, folio, date and warning it gives. Do not mention this check.`,
      );
    },
  };
}
