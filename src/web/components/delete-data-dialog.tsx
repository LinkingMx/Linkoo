import { useState } from 'react';
import { t } from '../../shared/i18n';
import { errorMessage, post } from '../lib/api';
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle, Input, Notice } from './ui';

const confirmation = 'ELIMINAR';

function clearLocalKeys() {
  try {
    for (const key of Object.keys(localStorage))
      if (key.startsWith('nod.')) localStorage.removeItem(key);
  } catch {
    return;
  }
}

export function DeleteDataDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
}) {
  const [step, setStep] = useState<1 | 2>(1);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function close(next: boolean) {
    if (busy) return;
    if (!next) {
      setStep(1);
      setTyped('');
      setError('');
    }
    onOpenChange(next);
  }

  async function remove() {
    setBusy(true);
    setError('');
    try {
      await post('/api/account/delete-data', { confirm: confirmation });
      clearLocalKeys();
      window.location.reload();
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogTitle>{t('Delete my data')}</DialogTitle>
        {step === 1 ? (
          <>
            <DialogDescription>
              {t(
                'This permanently deletes your conversations, memory, saved logins and cards, schedules, tasks, notifications, and your connected apps, chat channels and model connections.',
              )}
            </DialogDescription>
            <p className="field-hint">
              {t(
                'This cannot be undone. The server and this app stay, empty, and you start setup again.',
              )}
            </p>
            <div className="dialog-actions">
              <Button variant="ghost" onClick={() => close(false)}>
                {t('Cancel')}
              </Button>
              <Button variant="destructive" onClick={() => setStep(2)}>
                {t('Continue')}
              </Button>
            </div>
          </>
        ) : (
          <>
            <DialogDescription>
              {t('Type {word} to confirm that you want to delete all your data.', {
                word: confirmation,
              })}
            </DialogDescription>
            <Input
              value={typed}
              aria-label={t('Confirmation word')}
              autoCapitalize="characters"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              disabled={busy}
              onChange={(event) => setTyped(event.target.value)}
            />
            {error && <Notice>{error}</Notice>}
            <div className="dialog-actions">
              <Button variant="ghost" disabled={busy} onClick={() => close(false)}>
                {t('Cancel')}
              </Button>
              <Button
                variant="destructive"
                disabled={busy || typed.trim() !== confirmation}
                onClick={() => void remove()}
              >
                {busy ? t('Deleting…') : t('Delete my data')}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
