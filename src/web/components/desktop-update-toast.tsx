import { useEffect, useState } from 'react';
import { ArrowUp } from './icons';
import { Button } from './ui';
import {
  desktopUpdateStatus,
  downloadDesktopUpdate,
  dismissDesktopUpdate,
  restartDesktopUpdate,
  retryDesktopUpdate,
  subscribeDesktopUpdateStatus,
  type DesktopUpdateStatus,
} from '../lib/desktop';
import { docsUrl } from '../../shared/brand';
import { t } from '../../shared/i18n';

export function DesktopUpdateToast() {
  const [status, setStatus] = useState<DesktopUpdateStatus>();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState<{ key: string; message: string }>();
  const failure = status?.failure?.dismissed ? undefined : status?.failure;
  const statusKey = `${failure?.id ?? ''}:${status?.readyVersion ?? ''}`;

  useEffect(() => {
    let received = false;
    const unsubscribe = subscribeDesktopUpdateStatus((value) => {
      received = true;
      setStatus(value);
    });
    void desktopUpdateStatus()
      ?.then((value) => {
        if (!received) setStatus(value);
      })
      .catch(() => {});
    return unsubscribe;
  }, []);

  const version = status?.readyVersion ?? '';
  if (!status || (!failure && (!version || version === status.dismissedVersion))) return null;
  const busy = pending || status.checking;
  const steps: Partial<Record<DesktopUpdateStatus['phase'], string>> = {
    checking: t('Checking…'),
    preparing: t('Preparing…'),
    downloading: t('Downloading…'),
  };
  const step =
    status.phase === 'downloading' && status.progress !== undefined
      ? t('Downloading {progress}%', { progress: status.progress })
      : (steps[status.phase] ?? t('Please wait…'));
  const title = failure
    ? pending
      ? t('Linkoo is trying again')
      : {
          checking: t('Linkoo could not check for updates'),
          preparing: t('Linkoo could not prepare the update'),
          downloading: t('Linkoo could not download the update'),
          restart: t('Linkoo could not restart to update'),
        }[failure.phase]
    : t('Linkoo {version} is ready', { version });

  return (
    <aside className="desktop-update-toast" role="status" aria-label={t('Linkoo update')}>
      <span className="desktop-update-toast-icon" aria-hidden="true">
        <ArrowUp size={14} />
      </span>
      <div className="desktop-update-toast-content">
        <strong>{title}</strong>
        {failure ? (
          !pending && (
            <>
              <p role="alert">{failure.message}</p>
              <p>{t('You can keep using Linkoo.')}</p>
            </>
          )
        ) : (
          <p>
            {t('Linkoo will update when you quit. You can also restart now.')}{' '}
            <a
              href={`https://github.com/n8n-io/nod/releases/tag/nod-v${encodeURIComponent(version)}`}
              target="_blank"
              rel="noreferrer"
            >
              {t('Release notes')}
            </a>
          </p>
        )}
        {failed?.key === statusKey && <p role="alert">{failed.message}</p>}
        <div className="desktop-update-toast-actions">
          <Button
            type="button"
            size="sm"
            disabled={busy || (!failure && status.phase !== 'ready')}
            onClick={() => {
              setPending(true);
              setFailed(undefined);
              void (failure ? retryDesktopUpdate(failure.id) : restartDesktopUpdate())
                .catch((error) => setFailed({ key: statusKey, message: error.message }))
                .finally(() => setPending(false));
            }}
          >
            {busy
              ? step
              : failure
                ? failure.phase === 'restart'
                  ? t('Retry restart')
                  : t('Try again')
                : t('Restart to update')}
          </Button>
          {failure && (
            <Button asChild variant="outline" size="sm">
              <a
                href={docsUrl ? `${docsUrl}get-started/install-desktop/` : undefined}
                target="_blank"
                rel="noreferrer"
                onClick={(event) => {
                  event.preventDefault();
                  void downloadDesktopUpdate()
                    .then((opened) => (opened ? dismissDesktopUpdate(failure.id) : undefined))
                    .catch((error) => setFailed({ key: statusKey, message: error.message }));
                }}
              >
                {t('Download Linkoo')}
              </a>
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setFailed(undefined);
              void dismissDesktopUpdate(failure ? failure.id : version).catch((error) =>
                setFailed({ key: statusKey, message: error.message }),
              );
            }}
          >
            {failure ? t('Dismiss') : t('Later')}
          </Button>
        </div>
      </div>
    </aside>
  );
}
