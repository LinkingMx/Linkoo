import type { ReactNode } from 'react';
import { docsUrl, supportEmail, supportUrl } from '../../shared/brand';
import {
  ArrowUpRight,
  ChartColumn,
  Globe2,
  LockKeyhole,
  MessageSquareText,
  type IconComponent,
} from './icons';
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from './ui';
import { t } from '../../shared/i18n';

// Linkoo: the details page lives on nod.n8n.io; hidden until docsUrl is set.
const detailsUrl = docsUrl ? `${docsUrl}trust/privacy/` : null;

function Item({
  icon: Icon,
  title,
  state,
  children,
}: {
  icon: IconComponent;
  title: string;
  state?: string;
  children: ReactNode;
}) {
  return (
    <li>
      <Icon size={20} aria-hidden="true" />
      <div>
        <p className="data-sharing-title">
          <strong>{title}</strong>
          {state && <span>{state}</span>}
        </p>
        <p>{children}</p>
      </div>
    </li>
  );
}

const state = (on: boolean) => (on ? t('On') : t('Off'));

export function DataSharing({
  usage,
  traces,
  className,
}: {
  usage?: boolean;
  traces?: boolean;
  className?: string;
}) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button type="button" className={className}>
          {t('How Linkoo uses your data')}
        </button>
      </DialogTrigger>
      <DialogContent className="data-sharing">
        <DialogTitle>{t('How Linkoo uses your data')}</DialogTitle>
        <DialogDescription>
          {t(
            'These switches control usage data and conversation traces. Connected services receive the data they need to do your work.',
          )}
        </DialogDescription>
        <ul>
          {usage !== undefined && (
            <Item icon={ChartColumn} title={t('Usage data')} state={state(usage)}>
              {t(
                'Not sent unless your operator turns on a usage data service. If they do, it covers feature use, task types, failures, fixed About you choices and survey answers. Survey answers are sent as entered and may contain personal details. Chat messages and memory stay out. Usage data also includes browser details, screen sizes, and analytics session and window IDs. It has no screen recordings or session replays. Your email needs separate consent.',
              )}
            </Item>
          )}
          {traces !== undefined && (
            <Item icon={MessageSquareText} title={t('Conversation traces')} state={state(traces)}>
              {t(
                'Off by default for new owners. Linkoo has no default trace service. If your operator sets one, it receives conversations and app results. Linkoo removes personal details it recognizes. Traces can still identify you. Traces include a stable analytics ID whenever trace sharing is on, even if usage sharing is off. It links traces across conversations. It can also link them to stored usage data, About you choices, and an email you gave with consent to updates.',
              )}
            </Item>
          )}
          <Item icon={Globe2} title={t('Your models and connected apps')}>
            {t(
              "Your model services receive your conversation and what Linkoo reads. By default, managed app calls pass through n8n's connection service and Composio, including email content. App connections use Composio through n8n's connection service.",
            )}
          </Item>
          <Item icon={LockKeyhole} title={t('Saved passwords and cards')}>
            {t(
              'Encrypted in Vault on your Linkoo computer or server. Linkoo fills secret values on websites for sign-ins and payments you allow. Tools that fill saved values do not return them to the model. Private content visible in screenshots can still reach your model services.',
            )}
          </Item>
        </ul>
        <p>
          {t(
            "When Composio Zero Data Retention is on, it limits covered execution logs. Composio's own sign-in apps need a Composio Enterprise plan for this coverage. Composio still processes calls and keeps metadata. Tool search queries, files and trigger events have separate rules.",
          )}
        </p>
        <p>
          {t(
            'Linkoo has no default usage data or trace service. Services your operator sets up use their own storage and retention rules.',
          )}
        </p>
        <p>
          {t(
            "If your operator enables usage sharing and you consent to updates, your email address and consent record can be linked to usage data in the operator's analytics service. The signup also includes fixed About you choices only if you shared them successfully. A failed signup can leave data in either service.",
          )}
        </p>
        <p>
          {t(
            'Turning a switch off stops new sends for that setting. A send already in progress can finish. Ask Linking support to delete data sent to an operator service:',
          )}{' '}
          <a href={supportUrl} target="_blank" rel="noreferrer">
            {supportEmail}
          </a>
          .
        </p>
        <div className="data-sharing-actions">
          {detailsUrl && (
            <a href={detailsUrl} target="_blank" rel="noreferrer">
              {t('Full details')} <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          )}
          <DialogClose asChild>
            <Button>{t('Got it')}</Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
