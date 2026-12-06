import type { RevealStep } from '../motion';
import { t } from '../../../../shared/i18n';

export const connectionSequence: RevealStep[] = [{ typing: 500 }, { wait: 200 }, { wait: 200 }];

export const emailCopy = {
  get introduction() {
    return t(
      'I’m here to take things off your plate. Connect your email and I’ll look through your recent messages to suggest a few tasks I can handle for you.',
    );
  },
  get action() {
    return t('Connect via Composio');
  },
  get note() {
    return t(
      'Google or Microsoft will ask you to allow Composio, the service Linkoo uses to connect your apps.',
    );
  },
};

export function ComposioMark({ src = '/logos/composio.svg' }: { src?: string }) {
  return (
    <span
      className="ob-composio"
      aria-hidden="true"
      style={{ maskImage: `url(${src})`, WebkitMaskImage: `url(${src})` }}
    />
  );
}
