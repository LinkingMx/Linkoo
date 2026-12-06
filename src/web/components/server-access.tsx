import { t } from '../../shared/i18n.ts';
import { useState, type FormEvent } from 'react';
import { apiResponse, responseError } from '../lib/api';
import { shorten } from '../../shared/text.ts';
import { NodGlyph } from './motion';
import { brandCredit, docsUrl, legalLinks, supportEmail } from '../../shared/brand.ts';
import { Button, Field, Input, Notice } from './ui';

export function ServerAccess({ onConnected }: { onConnected(): Promise<boolean> }) {
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !key.trim()) return;
    setBusy(true);
    setError('');
    try {
      const response = await apiResponse('/api/access', {
        method: 'POST',
        redirect: 'error',
        body: JSON.stringify({ key: key.trim() }),
      });
      if (!response.ok) {
        const { message } = await responseError(response);
        setError(
          response.status === 401
            ? t('Check your token and try again.')
            : t('Could not connect (HTTP {status}): {message}', {
                status: response.status,
                message: shorten(message, 200),
              }),
        );
        return;
      }
      if (!(await onConnected())) throw new Error('The server session could not be opened.');
      setKey('');
    } catch {
      setError(t('Could not connect. Try again.'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="server-access-page">
      <form
        className="server-access"
        aria-labelledby="server-access-title"
        onSubmit={(event) => void connect(event)}
      >
        <header className="server-access-header">
          <NodGlyph size={72} mode="still" />
          <p className="server-access-eyebrow" aria-hidden="true">
            ┤ LINKOO ├
          </p>
          <h1 id="server-access-title">{t('Connect to Linkoo')}</h1>
          <p>
            {t(
              'This server runs your assistant. Every browser and app you connect to it shares the same chats, files and connected apps.',
            )}
          </p>
        </header>
        <Field
          label={t('Authentication token')}
          hint={t(
            'On a self-hosted server, find NOD_AUTH_TOKEN in its .env file. For a local source install, use the access link printed when Linkoo starts.',
          )}
        >
          <Input
            type="password"
            autoComplete="current-password"
            name="token"
            value={key}
            onChange={(event) => setKey(event.target.value)}
            required
            disabled={busy}
          />
        </Field>
        {error && <Notice>{error}</Notice>}
        <Button type="submit" disabled={busy || !key.trim()}>
          {busy ? t('Connecting…') : t('Connect')}
        </Button>
        <p className="server-access-note">
          {t('Keep this token private. It gives full access to your assistant.')}{' '}
          {docsUrl && (
            <a className="ob-link" href={docsUrl} target="_blank" rel="noreferrer">
              {t('Read the self-host guide')}
            </a>
          )}{' '}
          {t('Need help?')} <a href={`mailto:${supportEmail}`}>{supportEmail}</a>
        </p>
        {legalLinks && (
          <p className="server-access-credit">
            <a href={legalLinks.terms} target="_blank" rel="noreferrer">
              {t('Terms of Use')}
            </a>
            {' · '}
            <a href={legalLinks.privacy} target="_blank" rel="noreferrer">
              {t('Privacy policy')}
            </a>
          </p>
        )}
        <p className="server-access-credit">{brandCredit}</p>
      </form>
    </main>
  );
}
