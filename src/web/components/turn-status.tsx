import { CircleCheck, CircleDashed, LoaderCircle, MessageCircle, CircleAlert } from './icons';
import type { TurnStatus } from '../../shared/contracts';
import { t } from '../../shared/i18n';

export const statusLabels: Record<TurnStatus, string> = {
  get queued() {
    return t('Queued');
  },
  get running() {
    return t('Working');
  },
  get waiting() {
    return t('Needs your input');
  },
  get succeeded() {
    return t('Done');
  },
  get failed() {
    return t('Could not finish');
  },
  get cancelled() {
    return t('Stopped');
  },
};

export function StatusIcon({ status }: { status: TurnStatus }) {
  if (status === 'running') return <LoaderCircle size={16} className="spin" aria-hidden="true" />;
  if (status === 'waiting') return <MessageCircle size={16} aria-hidden="true" />;
  if (status === 'succeeded') return <CircleCheck size={16} aria-hidden="true" />;
  if (status === 'failed') return <CircleAlert size={16} aria-hidden="true" />;
  return <CircleDashed size={16} aria-hidden="true" />;
}
