import { reactionEmoji } from '../../shared/emoji';
import { t } from '../../shared/i18n';

const names: Record<string, string> = {
  '👍': t('thumbs up'),
  '👎': t('thumbs down'),
  '❤️': t('red heart'),
  '😂': t('face with tears of joy'),
  '🎉': t('party popper'),
  '😮': t('face with open mouth'),
  '🙏': t('folded hands'),
};

export function reactionName(value: string) {
  const emoji = reactionEmoji(value);
  return names[emoji] ?? emoji;
}

export function nextReaction(current: string | null, selected: string) {
  return current && reactionEmoji(current) === reactionEmoji(selected) ? null : selected;
}
