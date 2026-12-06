import { Fragment, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { ApprovalState, MessageApproval } from '../../shared/contracts';
import { errorMessage } from '../lib/api';
import { ChoiceBadge, ChoiceCopy } from './answer-choices';
import { AlertCircle, ArrowDown, Check, LoaderCircle, X } from './icons';
import { ServiceLogo } from './service-logo';
import { Button } from './ui';
import { haptic } from '../lib/native-app';
import { t, tc } from '../../shared/i18n';

function shownLabel(text: string) {
  switch (text) {
    case 'Approve':
      return tc('approval', 'Approve');
    case 'Cancel':
      return t('Cancel');
    case 'No':
      return t('No');
    case 'Skip this step':
      return tc('approval', 'Skip this step');
    case 'Stop the task':
      return tc('approval', 'Stop the task');
    case 'Read source observations':
      return tc('approval', 'Read source observations');
    case 'Call a connected API':
      return tc('approval', 'Call a connected API');
    case 'Run a tool on a connected app':
      return tc('approval', 'Run a tool on a connected app');
    case 'Run a connected command line tool':
      return tc('approval', 'Run a connected command line tool');
    case 'Delete an email permanently':
      return tc('approval', 'Delete an email permanently');
    case 'Delete an unsent draft permanently':
      return tc('approval', 'Delete an unsent draft permanently');
    case 'Continue in the browser':
      return tc('approval', 'Continue in the browser');
    case 'Use a saved sign-in':
      return tc('approval', 'Use a saved sign-in');
    case 'Change spending limits':
      return tc('approval', 'Change spending limits');
    case 'Send a bug report to Linking support':
      return tc('approval', 'Send a bug report to Linking support');
    case 'Change the model':
      return tc('approval', 'Change the model');
    case 'Change Linkoo settings':
      return tc('approval', 'Change Linkoo settings');
    case 'Pause a schedule':
      return tc('approval', 'Pause a schedule');
    case 'Create a schedule':
      return tc('approval', 'Create a schedule');
    case 'Change a schedule':
      return tc('approval', 'Change a schedule');
    case 'Change memory':
      return tc('approval', 'Change memory');
    case 'Change your rules':
      return tc('approval', 'Change your rules');
    case 'Change a Linkoo setting':
      return tc('approval', 'Change a Linkoo setting');
    case 'Run an action':
      return tc('approval', 'Run an action');
    default:
      return text;
  }
}

function shownVerb(verb: string) {
  switch (verb) {
    case 'Send':
      return t('Send');
    case 'Delete':
      return t('Delete');
    case 'Remove':
      return tc('approval', 'Remove');
    case 'Create':
      return tc('approval', 'Create');
    case 'Update':
      return tc('approval', 'Update');
    case 'Add':
      return tc('approval', 'Add');
    case 'Reply':
      return tc('approval', 'Reply');
    case 'Forward':
      return tc('approval', 'Forward');
    case 'Archive':
      return tc('approval', 'Archive');
    case 'Move':
      return tc('approval', 'Move');
    case 'Post':
      return tc('approval', 'Post');
    case 'Share':
      return tc('approval', 'Share');
    default:
      return shownLabel(verb);
  }
}

function shownField(label: string) {
  switch (label) {
    case 'To':
      return tc('approval', 'To');
    case 'Cc':
      return t('Cc');
    case 'Bcc':
      return tc('approval', 'Bcc');
    case 'Channel':
      return tc('approval', 'Channel');
    case 'Subject':
      return tc('approval', 'Subject');
    default:
      return label;
  }
}

export function ActionCard({
  label,
  title,
  logo,
  settled = false,
  footer,
  children,
}: {
  label: string;
  title?: ReactNode;
  logo?: ReactNode;
  settled?: boolean;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      className={`action-card${settled ? ' action-card-settled' : ''}`}
      aria-label={label}
      data-analytics-private
    >
      {title && (
        <>
          <header className="action-card-header">
            {logo}
            <h3 className="action-card-title">{title}</h3>
          </header>
          <div className="action-card-divider" aria-hidden="true" />
        </>
      )}
      <div className="action-card-body">{children}</div>
      {footer}
    </section>
  );
}

export function ApprovalFields({
  fields,
  body,
  bodyCut = false,
}: {
  fields: Array<{ label: string; value: string }>;
  body?: string;
  bodyCut?: boolean;
}) {
  return (
    <>
      <dl className="action-card-fields">
        {fields.map((field) => (
          <Fragment key={field.label}>
            <dt>{shownField(field.label)}</dt>
            <dd>{field.value}</dd>
          </Fragment>
        ))}
      </dl>
      {body && <div className="action-card-content">{body}</div>}
      {bodyCut && (
        <p className="action-card-cut">{t('Only the start is shown. The rest is included too.')}</p>
      )}
    </>
  );
}

type Answer = (approved: boolean, label: string) => Promise<boolean | 'unavailable'>;

function useApproval(approval: MessageApproval, disabled: boolean, onAnswer?: Answer) {
  const [answered, setAnswered] = useState<ApprovalState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (approval.state === 'pending') return;
    setAnswered(null);
    setError('');
  }, [approval.state]);
  async function answer(approved: boolean, label: string) {
    if (!onAnswer || busy || disabled) return;
    haptic(approved ? 'success' : 'warning');
    setBusy(true);
    setError('');
    const focused = document.activeElement;
    const message = focused?.closest<HTMLElement>('[data-message-id]');
    try {
      const sent = await onAnswer(approved, label);
      if (
        sent === true &&
        message?.isConnected &&
        (document.activeElement === focused ||
          (document.activeElement === document.body && !focused?.isConnected))
      )
        message.focus({ preventScroll: true });
      if (!mounted.current) return;
      if (sent === 'unavailable') setError(t('This can no longer be answered here.'));
      else if (sent) setAnswered(approved ? 'working' : 'declined');
      else setError(t('Your answer could not be sent. Try again.'));
    } catch (cause) {
      if (mounted.current) setError(errorMessage(cause));
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  return {
    state: approval.state === 'pending' && answered ? answered : approval.state,
    locked: busy || disabled || !onAnswer,
    error,
    answer,
  };
}

function ApprovalStatus({
  state,
  sends = false,
  notRun = false,
}: {
  state: ApprovalState;
  sends?: boolean;
  notRun?: boolean;
}) {
  return (
    <span className="action-card-status" data-state={state} role="status">
      {state === 'working' && <LoaderCircle size={16} className="spin" aria-hidden="true" />}
      {state === 'done' && <Check size={16} aria-hidden="true" />}
      {state === 'declined' && <X size={16} aria-hidden="true" />}
      {state === 'working'
        ? sends
          ? t('Sending…')
          : t('Working…')
        : state === 'done'
          ? sends
            ? t('Sent')
            : t('Done')
          : state === 'declined'
            ? t('Cancelled')
            : notRun
              ? t('Not run')
              : t('Expired')}
    </span>
  );
}

function UncertainNote({ app }: { app: string }) {
  return (
    <div className="action-card-note" role="status">
      <p className="action-card-note-title">
        <AlertCircle size={16} aria-hidden="true" />
        {t('May have run')}
      </p>
      <p>
        {app
          ? t(
              '{app} didn’t confirm it, and Linkoo won’t retry it. Check {app} before trying again.',
              { app },
            )
          : t(
              'The app didn’t confirm it, and Linkoo won’t retry it. Check the app before trying again.',
            )}
      </p>
    </div>
  );
}

interface ApprovalProps {
  approval: MessageApproval;
  disabled?: boolean;
  onAnswer?: Answer;
  onStopTask?(): Promise<void>;
  taskStopped?: boolean;
  children: ReactNode;
}

function declineLabel(approval: MessageApproval) {
  return approval.decline ?? (/^cancel\b/i.test(approval.title) ? 'No' : 'Cancel');
}

export function ApprovalChoiceCard({
  approval,
  disabled = false,
  onAnswer,
  onStopTask,
  taskStopped = false,
  children,
}: ApprovalProps) {
  const id = useId();
  const { state, locked, error, answer } = useApproval(approval, disabled, onAnswer);
  const [stopping, setStopping] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [stopError, setStopError] = useState('');
  const task = Boolean(onStopTask);
  const rows = task
    ? [approval.title, 'Skip this step', 'Stop the task']
    : [approval.title, declineLabel(approval)];
  const ended =
    task &&
    (stopped || taskStopped) &&
    (state === 'pending' || (state === 'expired' && !approval.failure));
  const chosen = ended ? 2 : state === 'declined' ? 1 : 0;
  const stop = async () => {
    if (!onStopTask || stopping || locked) return;
    setStopping(true);
    setStopError('');
    try {
      await onStopTask();
      setStopped(true);
    } catch (cause) {
      setStopError(errorMessage(cause));
    } finally {
      setStopping(false);
    }
  };
  return (
    <section
      className={`action-card choice-card${state === 'pending' && !ended ? '' : ' action-card-settled'}`}
      aria-labelledby={`${id}-question`}
      data-analytics-private
    >
      <div className="choice-card-heading">
        <div id={`${id}-question`} className="choice-card-title">
          {children}
        </div>
      </div>
      {state === 'pending' && !ended ? (
        <div className="choice-card-list" role="group" aria-labelledby={`${id}-question`}>
          {rows.map((label, index) => (
            <button
              key={label}
              type="button"
              className="choice-card-row"
              aria-disabled={locked || stopping}
              onClick={() => {
                if (stopping) return;
                setStopError('');
                if (index === 2) void stop();
                else void answer(index === 0, label);
              }}
            >
              <ChoiceBadge index={index} />
              <ChoiceCopy label={stopping && index === 2 ? t('Stopping…') : shownLabel(label)} />
            </button>
          ))}
        </div>
      ) : (
        <div className="choice-card-list" role="group" aria-label={t('Your answer')}>
          <div className="choice-card-row choice-card-chosen">
            {(ended || state !== 'expired') && <ChoiceBadge index={chosen} on />}
            <ChoiceCopy
              label={
                ended
                  ? t('Task stopped')
                  : state === 'expired'
                    ? approval.failure
                      ? t('Not run')
                      : t('Expired')
                    : shownLabel(rows[chosen]!)
              }
            />
            {(state === 'working' || state === 'done') && <ApprovalStatus state={state} />}
          </div>
        </div>
      )}
      {stopError && (
        <div className="choice-card-footer">
          <p className="choice-card-error" role="alert">
            {stopError}
          </p>
        </div>
      )}
      {state === 'uncertain' && <UncertainNote app={approval.app} />}
      {approval.failure && (
        <div className="choice-card-footer">
          <p className="choice-card-error" role="alert">
            {approval.failure}
          </p>
        </div>
      )}
      {error && (
        <div className="choice-card-footer">
          <p className="choice-card-error" role="alert">
            {error}
          </p>
        </div>
      )}
    </section>
  );
}

export function ApprovalCard({ approval, disabled = false, onAnswer, children }: ApprovalProps) {
  const { state, locked, error, answer } = useApproval(approval, disabled, onAnswer);
  const verb = approval.title.split(' ')[0] || 'Approve';
  const refusal = declineLabel(approval);
  return (
    <ActionCard
      label={
        approval.app ? `${approval.app}: ${shownLabel(approval.title)}` : shownLabel(approval.title)
      }
      title={shownLabel(approval.title)}
      logo={approval.slug ? <ServiceLogo slug={approval.slug} size={20} /> : undefined}
      settled={state !== 'pending'}
      footer={
        state === 'pending' ? (
          <div className="action-card-actions">
            {error && (
              <p className="action-card-error" role="alert">
                {error}
              </p>
            )}
            <Button
              type="button"
              variant="ghost"
              aria-disabled={locked}
              onClick={() => void answer(false, refusal)}
            >
              {shownLabel(refusal)}
            </Button>
            <Button
              type="button"
              variant={/^(delete|remove|trash)\b/i.test(verb) ? 'destructive' : 'default'}
              aria-disabled={locked}
              onClick={() => void answer(true, verb)}
            >
              {shownVerb(verb)}
            </Button>
          </div>
        ) : state === 'uncertain' ? (
          <UncertainNote app={approval.app} />
        ) : (
          <div className="action-card-footer">
            <ApprovalStatus
              state={state}
              sends={verb === 'Send'}
              notRun={Boolean(approval.failure)}
            />
          </div>
        )
      }
    >
      {children}
      {approval.failure && (
        <p className="action-card-error" role="alert">
          {approval.failure}
        </p>
      )}
    </ActionCard>
  );
}

export function CodeRequestCard() {
  return (
    <ActionCard label={t('Waiting for a security code')} title={t('Card security code')}>
      <div className="code-card-slots" aria-hidden="true">
        {Array.from({ length: 3 }, (_, index) => (
          <span key={index} />
        ))}
      </div>
      <p className="code-card-hint">
        <ArrowDown size={16} aria-hidden="true" />
        {t('Send the 3- or 4-digit code from your card by itself in the message box.')}
      </p>
    </ActionCard>
  );
}
