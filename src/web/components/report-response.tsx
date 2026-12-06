import { useState, type FormEvent } from 'react';
import { post, errorMessage } from '../lib/api';
import { supportEmail } from '../../shared/brand';
import { t } from '../../shared/i18n';
import { Button, Dialog, DialogContent, DialogTitle, Notice } from './ui';

const reasons = [
  {
    id: 'offensive',
    get label() {
      return t('Offensive or harmful');
    },
  },
  {
    id: 'incorrect',
    get label() {
      return t('Incorrect or misleading');
    },
  },
  {
    id: 'other',
    get label() {
      return t('Other');
    },
  },
] as const;

export function ReportResponseDialog({
  messageId,
  open,
  onOpenChange,
}: {
  messageId: string;
  open: boolean;
  onOpenChange(open: boolean): void;
}) {
  const [reason, setReason] = useState<(typeof reasons)[number]['id']>('offensive');
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await post('/api/reports', { messageId, reason, ...(comment.trim() && { comment }) });
      setSent(true);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (busy) return;
        if (!value) {
          setSent(false);
          setComment('');
          setError('');
        }
        onOpenChange(value);
      }}
    >
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>{t('Report this response')}</DialogTitle>
        {sent ? (
          <div className="feedback-form">
            <p role="status">
              {t(
                'Thanks. We review reports within 24 hours. You can also write to us at {email}.',
                {
                  email: supportEmail,
                },
              )}
            </p>
            <Button type="button" onClick={() => onOpenChange(false)}>
              {t('Close')}
            </Button>
          </div>
        ) : (
          <form className="feedback-form" onSubmit={(event) => void submit(event)}>
            <fieldset disabled={busy}>
              <legend>{t('Why are you reporting it?')}</legend>
              {reasons.map((item) => (
                <label key={item.id} style={{ display: 'flex', gap: 8, padding: '4px 0' }}>
                  <input
                    type="radio"
                    name="report-reason"
                    checked={reason === item.id}
                    onChange={() => setReason(item.id)}
                  />
                  {item.label}
                </label>
              ))}
            </fieldset>
            <label>
              {t('Comment (optional)')}
              <textarea
                value={comment}
                maxLength={2000}
                rows={3}
                disabled={busy}
                onChange={(event) => setComment(event.target.value)}
                style={{ width: '100%' }}
              />
            </label>
            {error && <Notice>{error}</Notice>}
            <Button type="submit" disabled={busy}>
              {busy ? t('Sending…') : t('Send')}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
