import type { Configuration } from '../../shared/contracts';
import { Notice } from './ui';
import { t } from '../../shared/i18n';

export function SetupNotice({ configuration }: { configuration: Configuration }) {
  if (configuration.integrationsReady) return null;
  return (
    <Notice kind="info">
      {configuration.integrationsOff ?? t('App connections are unavailable. Try again later.')}
    </Notice>
  );
}
