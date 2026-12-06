import { useState } from 'react';
import { modelProviderNames, type ModelsResponse } from '../../shared/models';
import { t } from '../../shared/i18n';
import { usePageData } from '../hooks/use-page-data';
import { errorMessage, post } from '../lib/api';
import { sessionStore } from '../lib/session';
import { DataSharing } from './data-sharing';
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle, Notice } from './ui';

export async function setAiConsent(accepted: boolean) {
  await post('/api/account/ai-consent', { accepted });
  await sessionStore.refresh();
}

function providerNames(models: ModelsResponse | null | undefined) {
  if (!models) return [];
  const used = [models.selection, models.light, ...models.backups]
    .filter((selection) => selection !== null && selection !== undefined)
    .map((selection) => models.connections.find((item) => item.id === selection.connectionId))
    .filter((connection) => connection !== undefined)
    .map(
      (connection) =>
        modelProviderNames[connection.provider as keyof typeof modelProviderNames] ??
        connection.label,
    );
  return [...new Set(used)];
}

export function AiConsentGate({ open, onLater }: { open: boolean; onLater(): void }) {
  const models = usePageData<ModelsResponse>('/api/models');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const providers = providerNames(models.data);
  const provider = providers.length ? providers.join(', ') : t('your AI provider');
  return (
    <Dialog open={open} onOpenChange={(next) => !next && !saving && onLater()}>
      <DialogContent className="ai-consent">
        <DialogTitle>{t('Before you start')}</DialogTitle>
        <DialogDescription>
          {t(
            'Linkoo sends your messages, the files you share and what it reads from your connected apps to the AI model provider you chose: {provider}. When Linkoo uses a connected app, the request also goes to that app and its connection service.',
            { provider },
          )}
        </DialogDescription>
        <p>
          {t(
            'This is how Linkoo can answer you. Without your permission, Linkoo sends nothing to an AI provider. You can withdraw it any time in Settings.',
          )}
        </p>
        <p className="ai-consent-links">
          <DataSharing className="ai-consent-link" />
          <a href="/privacy" target="_blank" rel="noreferrer">
            {t('Privacy notice')}
          </a>
        </p>
        {error && <Notice>{error}</Notice>}
        <div className="ai-consent-actions">
          <Button variant="outline" disabled={saving} onClick={onLater}>
            {t('Not now')}
          </Button>
          <Button
            disabled={saving}
            onClick={() => {
              setSaving(true);
              setError('');
              void setAiConsent(true)
                .catch((cause) => setError(errorMessage(cause)))
                .finally(() => setSaving(false));
            }}
          >
            {t('Accept and continue')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function AiConsentBanner({ onReview }: { onReview(): void }) {
  return (
    <Notice kind="info">
      {t('Linkoo needs your permission to send data to your AI provider before you can chat.')}{' '}
      <button type="button" className="ai-consent-link" onClick={onReview}>
        {t('Review and accept')}
      </button>
    </Notice>
  );
}
