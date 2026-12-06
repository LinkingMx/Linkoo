import { useEffect, useState } from 'react';
import type { FeedbackReceipt } from '../../shared/feedback';
import { bugReportWhatsappLink } from '../../shared/brand';
import { api, errorMessage } from '../lib/api';
import { ActionCard } from './action-card';
import { AlertCircle, Bug, Check, Send } from './icons';
import { Button } from './ui';
import { t } from '../../shared/i18n';

type Draft = {
  summary: string;
  enabled: boolean;
  receipt: FeedbackReceipt | null;
};

export function BugReportCard({
  draftId,
  title,
  summary,
}: {
  draftId: string;
  title: string;
  summary: string;
}) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [receipt, setReceipt] = useState<FeedbackReceipt | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [handedOff, setHandedOff] = useState(false);
  const sent = receipt && receipt.status !== 'rejected' ? receipt : null;
  const done = handedOff || !!sent;

  useEffect(() => {
    const controller = new AbortController();
    api<Draft>(`/api/feedback/drafts/${draftId}`, { signal: controller.signal })
      .then((value) => {
        setDraft(value);
        if (value.receipt) applyReceipt(value.receipt);
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setError(errorMessage(cause));
      });
    return () => controller.abort();
  }, [draftId]);

  function applyReceipt(value: FeedbackReceipt) {
    setReceipt(value);
    setError(
      value.status === 'rejected' ? value.message || t('Couldn’t send the report. Try again.') : '',
    );
  }

  function send() {
    if (handedOff || !draft) return;
    window.open(bugReportWhatsappLink(draft.summary), '_blank', 'noopener,noreferrer');
    setHandedOff(true);
  }

  return (
    <ActionCard
      label={title}
      title={title}
      logo={<Bug size={20} className="bug-report-card-icon" aria-hidden="true" />}
      settled={done}
      footer={
        sent?.status === 'unknown' ? (
          <div className="action-card-note" role="status">
            <p className="action-card-note-title">
              <AlertCircle size={16} aria-hidden="true" />
              {t('Delivery not confirmed yet')}
            </p>
            {sent.message && <p>{sent.message}</p>}
            <button
              type="button"
              className="feedback-text-action"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  applyReceipt(await api<FeedbackReceipt>(`/api/feedback/${draftId}`));
                } catch (cause) {
                  setError(errorMessage(cause));
                } finally {
                  setBusy(false);
                }
              }}
            >
              {t('Check again')}
            </button>
          </div>
        ) : sent?.status === 'partial' ? (
          <div className="action-card-note" role="status">
            <p className="action-card-note-title">
              <AlertCircle size={16} aria-hidden="true" />
              {t('Sent without the diagnostic report')}
            </p>
            {sent.message && <p>{sent.message}</p>}
            {error && (
              <p className="action-card-error" role="alert">
                {error}
              </p>
            )}
            {sent?.issueUrl && (
              <a
                className="bug-report-card-link"
                href={sent.issueUrl}
                target="_blank"
                rel="noreferrer"
              >
                {t('View report')}
              </a>
            )}
            {sent.canRetryAttachments && (
              <button
                type="button"
                className="feedback-text-action"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    applyReceipt(
                      await api<FeedbackReceipt>(`/api/feedback/${draftId}/retry`, {
                        method: 'POST',
                        body: '{}',
                        signal: AbortSignal.timeout(90_000),
                      }),
                    );
                  } catch (cause) {
                    setError(errorMessage(cause));
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {t('Send the report again')}
              </button>
            )}
          </div>
        ) : done ? (
          <div className="action-card-footer">
            <span className="action-card-status" data-state="done" role="status">
              <Check size={16} aria-hidden="true" />
              {handedOff ? t('Opened WhatsApp with Linking') : t('Report sent')}
            </span>
            {sent?.issueUrl && (
              <a
                className="bug-report-card-link"
                href={sent.issueUrl}
                target="_blank"
                rel="noreferrer"
              >
                {t('View report')}
              </a>
            )}
          </div>
        ) : (
          <div className="action-card-actions">
            {error && (
              <p className="action-card-error" role="alert">
                {error}
              </p>
            )}
            <Button type="button" disabled={!draft} onClick={send}>
              <Send size={16} aria-hidden="true" />
              {t('Send to Linking on WhatsApp')}
            </Button>
          </div>
        )
      }
    >
      <p className="bug-report-card-summary">{draft?.summary ?? summary}</p>
    </ActionCard>
  );
}
