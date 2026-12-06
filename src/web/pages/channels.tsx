import { PageTitle } from '../components/page-title';
import { useEffect, useId, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  CircleCheck,
  ExternalLink,
  Settings,
  Unlink,
  UserRound,
} from '../components/icons';
import { IntegrationCard } from '../components/integration-card';
import { TelegramLink, TelegramSetup } from '../components/telegram-setup';
import {
  WhatsAppSetup,
  whatsappSetupHeading,
  type WhatsAppSetupStep,
} from '../components/whatsapp-setup';
import type { ChannelProvider, ChannelSetupSummary } from '../../shared/contracts';
import { telegramState, useChannelSettings } from '../hooks/use-channel-settings';
import { channelSetupBody, telegramBotUrl } from '../lib/secondary-pages';
import { formatDateTime } from '../lib/date-format';
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  Field,
  Input,
  Loading,
  Notice,
} from '../components/ui';
import { t, tc } from '../../shared/i18n';

const providers = [
  {
    id: 'telegram' as const,
    name: 'Telegram',
    get description() {
      return t('Message Linkoo in a private chat with your bot.');
    },
  },
  {
    id: 'whatsapp' as const,
    name: 'WhatsApp',
    get description() {
      return t('Chat with Linkoo in WhatsApp.');
    },
  },
];
const channelStatus = {
  'needs-setup': () => t('Needs setup'),
  'coming-soon': () => t('Coming soon'),
  'connection-failed': () => t('Connection failed'),
  connecting: () => t('Connecting'),
};
const whatsappSteps = [
  () => t('Before you begin'),
  () => t('Choose the numbers'),
  () => t('Verify your business app'),
  () => t('Set up message delivery'),
];

function withNode(text: string, marker: string, node: React.ReactNode) {
  const [before, after] = text.split(`{${marker}}`);
  return (
    <>
      {before}
      {node}
      {after}
    </>
  );
}

function ExternalLinkText({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a className="channel-external-link" href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <ExternalLink size={16} />
    </a>
  );
}

function TelegramChat({ url }: { url: string }) {
  const [phone, setPhone] = useState(false);
  const id = useId();
  return (
    <section className="channel-chat" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>{t('Chat from Telegram')}</h3>
      <div className="channel-chat-actions">
        <Button asChild>
          <a href={url} target="_blank" rel="noopener noreferrer">
            {t('Open on this computer')}
            <ExternalLink size={16} aria-hidden="true" />
          </a>
        </Button>
        <Button
          variant="outline"
          aria-expanded={phone}
          aria-controls={`${id}-phone`}
          onClick={() => setPhone((value) => !value)}
        >
          {t('Scan on phone')}
        </Button>
      </div>
      <div className="channel-chat-phone" id={`${id}-phone`} hidden={!phone}>
        <div className="channel-chat-qr" data-analytics-private>
          <QRCodeSVG
            value={url}
            size={160}
            marginSize={4}
            level="M"
            role="img"
            title={t('Open your Telegram bot on your phone')}
          />
        </div>
        <p>{t('Scan with your phone camera to open this bot in Telegram.')}</p>
      </div>
    </section>
  );
}

function ChannelSetupStep({
  step,
  fields,
  onField,
  policy,
  onPolicy,
}: {
  step: number;
  fields: Record<string, string>;
  onField(name: string, value: string): void;
  policy: boolean;
  onPolicy(value: boolean): void;
}) {
  const field = (name: string) => ({
    value: fields[name] ?? '',
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => onField(name, event.target.value),
  });
  if (step === 0)
    return (
      <>
        <p>
          {t(
            'Use a business bot number with Meta’s WhatsApp Cloud API. This does not connect your personal WhatsApp inbox.',
          )}
        </p>
        <ul className="channel-requirements">
          <li>{t('A Meta app with WhatsApp enabled')}</li>
          <li>{t('A business sender number and its credentials')}</li>
          <li>{t('A public HTTPS callback for messages')}</li>
        </ul>
        <p>
          {t(
            'Replies are available for 24 hours after your message. Delayed proactive messages are not supported.',
          )}
        </p>
        <label className="channel-policy">
          <Checkbox
            checked={policy}
            required
            onChange={(event) => onPolicy(event.target.checked)}
          />
          <span>
            {withNode(
              t('I have checked that my use is allowed under the {terms}.'),
              'terms',
              <ExternalLinkText href="https://www.whatsapp.com/legal/business-solution-terms">
                {t('current WhatsApp terms')}
              </ExternalLinkText>,
            )}
          </span>
        </label>
      </>
    );
  if (step === 1)
    return (
      <>
        <Field
          label={t('Business phone number ID')}
          hint={t(
            'Find the sender ID in Meta’s WhatsApp API setup. This is not the phone number itself.',
          )}
        >
          <Input
            inputMode="numeric"
            pattern="[0-9]+"
            required
            autoFocus
            {...field('phoneNumberId')}
          />
        </Field>
        <Field
          label={t('Your WhatsApp number')}
          hint={t('International digits without +. Only messages from this number are accepted.')}
        >
          <Input
            inputMode="tel"
            pattern="[0-9]{7,15}"
            placeholder="351910000000"
            required
            {...field('allowedNumber')}
          />
        </Field>
      </>
    );
  if (step === 2)
    return (
      <>
        <p>
          {t('Copy these from your Meta app. They stay outside chat and are encrypted when saved.')}
        </p>
        <Field label={t('Business access token')}>
          <Input type="password" autoComplete="off" required autoFocus {...field('accessToken')} />
        </Field>
        <Field label={t('Meta app secret')}>
          <Input type="password" autoComplete="off" required {...field('appSecret')} />
        </Field>
      </>
    );
  return (
    <>
      <p>
        {t(
          'Use these same callback settings in Meta, then subscribe the app to messages. Expose only this route; keep the rest of Linkoo private.',
        )}
      </p>
      <Field
        label={t('Public HTTPS callback')}
        hint={t('You can leave this blank and finish delivery setup later.')}
      >
        <Input
          type="url"
          pattern="https://.*"
          placeholder="https://your-domain.example/api/webhooks/whatsapp"
          autoFocus
          {...field('webhookUrl')}
        />
      </Field>
      <Field
        label={t('Webhook verification token')}
        hint={t(
          'Choose 16–256 letters, digits, underscores or hyphens. Use the same token in Meta; it will not be shown again.',
        )}
      >
        <Input
          type="password"
          autoComplete="off"
          minLength={16}
          maxLength={256}
          pattern="[A-Za-z0-9_-]{16,256}"
          required
          {...field('verifyToken')}
        />
      </Field>
    </>
  );
}

function ChannelCard({
  provider,
  setup,
  configured,
  connected,
  busy,
  onConnect,
  onPair,
  onReconnect,
  available,
  error,
  lastMessageAt,
}: {
  provider: (typeof providers)[number];
  setup?: ChannelSetupSummary;
  configured: boolean;
  connected: boolean;
  busy: boolean;
  onConnect(): void;
  onPair(): void;
  onReconnect(): void;
  available?: boolean;
  error?: string;
  lastMessageAt?: string | null;
}) {
  const comingSoon = 'comingSoon' in provider;
  const needsDelivery = Boolean(
    setup?.enabled &&
    (setup.webhookStatus === 'registration_pending' ||
      (setup.mode === 'webhook' && setup.webhookStatus !== 'registered')),
  );
  const needsPairing = Boolean(
    setup?.enabled &&
    ((provider.id === 'telegram' && !setup.allowedUserId) ||
      (setup.mode === 'linked' && setup.connectionState !== 'connected')),
  );
  const retrying =
    setup?.mode === 'linked' &&
    (setup.connectionState === 'connecting' || setup.connectionState === 'disconnected');
  const status: keyof typeof channelStatus | null = connected
    ? retrying
      ? 'connecting'
      : setup?.connectionState === 'awaiting_scan'
        ? 'needs-setup'
        : available === false
          ? 'connection-failed'
          : needsDelivery || needsPairing || !configured
            ? 'needs-setup'
            : null
    : comingSoon
      ? 'coming-soon'
      : null;
  const reconnect = setup?.enabled ? (
    <Button
      variant="outline"
      size="sm"
      aria-label={t('Reconnect {name}', { name: provider.name })}
      disabled={busy}
      onClick={onReconnect}
    >
      {t('Reconnect')}
    </Button>
  ) : null;
  return (
    <IntegrationCard
      id={`channel-${provider.id}`}
      className="channel-option"
      name={provider.name}
      logo={<img src={`/logos/${provider.id}.svg`} alt="" width={24} height={24} />}
      description={provider.description}
      detail={
        [
          setup?.managed ? t('Managed by your server.') : '',
          error ||
            (connected && !needsDelivery && !needsPairing && lastMessageAt !== undefined
              ? lastMessageAt
                ? t('Last message from you: {date}.', { date: formatDateTime(lastMessageAt) })
                : t('No message from you yet.')
              : ''),
        ]
          .filter(Boolean)
          .join(' ') || undefined
      }
      badge={
        status && (
          <span className="channel-chip" data-status={status}>
            {channelStatus[status]()}
          </span>
        )
      }
      actions={
        setup?.managed ? (
          reconnect
        ) : connected ? (
          <div className="channel-account-actions">
            {reconnect}
            {provider.id === 'telegram' && (needsDelivery || needsPairing) ? (
              <Button variant="outline" size="sm" disabled={busy} onClick={onPair}>
                {needsDelivery ? t('Retry connection') : t('Finish setup')}
                <ArrowRight size={16} />
              </Button>
            ) : needsDelivery ? (
              <Dialog>
                <DialogTrigger asChild>
                  <Button variant="outline" size="sm" disabled={busy}>
                    {t('Finish setup')}
                    <ArrowRight size={16} />
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogTitle>{t('Finish {name} setup', { name: provider.name })}</DialogTitle>
                  <DialogDescription>
                    {setup?.webhookStatus === 'registration_pending'
                      ? t('Restart Linkoo to retry the saved setup.')
                      : t('Finish the callback in Meta and subscribe to messages.')}
                  </DialogDescription>
                  {setup?.webhookUrl && (
                    <div className="channel-delivery-address">
                      <span>{t('Callback URL')}</span>
                      <code>{setup.webhookUrl}</code>
                    </div>
                  )}
                  {setup?.webhookStatus !== 'registration_pending' && (
                    <p>{t('Use the verification token you saved when connecting this channel.')}</p>
                  )}
                </DialogContent>
              </Dialog>
            ) : null}
            <Button
              variant="ghost"
              size="icon"
              data-manage-channel={provider.id}
              title={t('Manage {name}', { name: provider.name })}
              aria-label={t('Manage {name}', { name: provider.name })}
              disabled={busy}
              onClick={onConnect}
            >
              <Settings size={16} aria-hidden="true" />
            </Button>
          </div>
        ) : (
          !comingSoon && (
            <Button
              variant="outline"
              size="sm"
              className="channel-connect"
              aria-label={t('Connect {name}', { name: provider.name })}
              data-connect-channel={provider.id}
              disabled={busy}
              onClick={onConnect}
            >
              {t('Connect')}
            </Button>
          )
        )
      }
    />
  );
}

export function Channels() {
  const [editing, setEditing] = useState<ChannelProvider | null>(null);
  const {
    data,
    settings,
    error,
    setError,
    loadError,
    loading,
    busy,
    pairingUrl,
    setPairingUrl,
    load,
    save,
    pairingLink,
    remove,
    reconnect,
  } = useChannelSettings({
    watchTelegram: editing === 'telegram',
    watchWhatsApp: editing === 'whatsapp',
  });
  const [step, setStep] = useState(0);
  const [fields, setFields] = useState<Record<string, string>>({});
  const whatsappCloud = fields.connection === 'cloud';
  const [policy, setPolicy] = useState(false);
  const [resuming, setResuming] = useState(false);
  const [whatsappStep, setWhatsappStep] = useState<WhatsAppSetupStep>('start');
  const [removing, setRemoving] = useState<ChannelProvider | null>(null);
  const [removeError, setRemoveError] = useState('');
  const page = useRef<HTMLDivElement>(null);
  const removeTrigger = useRef<HTMLButtonElement | null>(null);
  const setupTrigger = useRef<HTMLButtonElement | null>(null);
  const manageTitle = useRef<HTMLHeadingElement>(null);
  const removeProvider = useRef<ChannelProvider | null>(null);
  const channels = providers.map((provider) => {
    const setup = settings?.channels.find((item) => item.provider === provider.id);
    const live = data?.channels.find((item) => item.provider === provider.id);
    const configured = Boolean(
      data?.channels.some((item) => item.provider === provider.id && item.status === 'configured'),
    );
    return {
      provider,
      setup,
      configured,
      connected: Boolean(setup?.enabled || configured),
      available: live?.available,
      error: live?.error,
      lastMessageAt: live?.lastMessageAt,
    };
  });
  const telegramSetup = channels[0].setup;
  const telegramStatus = telegramState(telegramSetup);
  const telegramUrl = telegramBotUrl(telegramSetup?.accountHandle);
  const telegramWaiting = editing === 'telegram' && telegramStatus.waiting;
  const telegramStage =
    editing !== 'telegram'
      ? ''
      : [
          telegramSetup?.enabled,
          telegramSetup?.webhookStatus,
          telegramSetup?.allowedUserId,
          telegramWaiting,
          pairingUrl,
        ].join(':');
  const connected = channels.filter((channel) => channel.connected);
  const available = channels.filter((channel) => !channel.connected);
  useEffect(() => {
    if (telegramStage)
      document
        .querySelector<HTMLElement>('[role="dialog"] [data-telegram-primary]')
        ?.focus({ preventScroll: true });
  }, [telegramStage]);
  function close() {
    setEditing(null);
    setFields({});
    setPolicy(false);
    setStep(0);
    setError('');
    setPairingUrl(null);
  }
  useEffect(() => {
    if (!settings?.ready) return;
    const openRequested = () => {
      const url = new URL(window.location.href);
      if (!url.searchParams.has('connect')) return;
      const requested = providers.find(({ id }) => id === url.searchParams.get('connect'))?.id;
      url.searchParams.delete('connect');
      window.history.replaceState(
        window.history.state,
        '',
        `${url.pathname}${url.search}${url.hash}`,
      );
      if (requested) open(requested);
    };
    openRequested();
    window.addEventListener('popstate', openRequested);
    return () => window.removeEventListener('popstate', openRequested);
  }, [settings?.ready]);
  function open(provider: ChannelProvider) {
    setupTrigger.current =
      document.activeElement instanceof HTMLButtonElement ? document.activeElement : null;
    setFields({});
    setPolicy(false);
    setError('');
    setStep(0);
    setEditing(provider);
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!editing || busy || !settings?.ready) return;
    if (editing === 'whatsapp' && whatsappCloud && step < whatsappSteps.length - 1) {
      setStep((value) => value + 1);
      return;
    }
    const provider = editing;
    const result = await save(provider, channelSetupBody(provider, fields, policy));
    if (provider === 'telegram') {
      if (result.ok && telegramState(result.channel).paired) close();
      else if (result.ok || result.channel?.enabled) setFields({});
    } else if (result.ok) close();
  }
  async function newTelegramLink() {
    if (busy || !settings?.ready) return;
    if (!(await pairingLink('telegram'))) return;
    setFields({});
    setEditing('telegram');
  }
  async function resumeTelegram() {
    if (busy || resuming) return;
    setupTrigger.current =
      document.activeElement instanceof HTMLButtonElement ? document.activeElement : null;
    setError('');
    setEditing('telegram');
    setResuming(true);
    try {
      const latest = await load();
      if (!latest?.ready) return;
      const state = telegramState(
        latest.channels.find((channel) => channel.provider === 'telegram'),
      );
      if (state.saved && !state.paired && !state.waiting) await newTelegramLink();
    } finally {
      setResuming(false);
    }
  }
  async function disconnect() {
    const provider = removing;
    if (!provider || busy) return;
    setRemoveError('');
    const failure = await remove(provider);
    if (failure === '') {
      setRemoving(null);
      close();
    } else if (failure) setRemoveError(failure);
  }
  function confirmDisconnect(provider: ChannelProvider) {
    removeTrigger.current =
      document.activeElement instanceof HTMLButtonElement ? document.activeElement : null;
    removeProvider.current = provider;
    setRemoveError('');
    setRemoving(provider);
  }
  const selected = channels.find((channel) => channel.provider.id === editing);
  const managing = Boolean(
    selected?.setup?.enabled &&
    !whatsappCloud &&
    (editing === 'telegram' ? telegramStatus.paired : selected.setup.mode !== 'linked'),
  );
  function cards(items: typeof channels) {
    return (
      <div className="channel-options">
        {items.map((channel) => (
          <ChannelCard
            key={channel.provider.id}
            {...channel}
            busy={busy || resuming || (!settings?.ready && !channel.setup?.managed)}
            onConnect={() => open(channel.provider.id)}
            onPair={() =>
              channel.provider.id === 'whatsapp' ? open('whatsapp') : void resumeTelegram()
            }
            onReconnect={async () => {
              if ((await reconnect(channel.provider.id)) && channel.setup?.mode === 'linked')
                open('whatsapp');
            }}
          />
        ))}
      </div>
    );
  }
  return (
    <div className="content-page secondary-page channels-page" ref={page}>
      <header className="page-heading secondary-heading">
        <PageTitle path="/channels" />
        <p className="channel-runtime-note">
          {t(
            'Linkoo must be running to receive messages. If Linkoo runs on this computer, keep the computer awake.',
          )}
        </p>
      </header>
      {(error || loadError) && !editing && <Notice>{error || loadError}</Notice>}
      {loadError && !editing && (
        <Button variant="outline" size="sm" disabled={loading || busy} onClick={() => void load()}>
          {loading ? t('Retrying…') : t('Retry loading')}
        </Button>
      )}
      {data?.error && !data.channels.some((channel) => channel.error === data.error) && (
        <Notice>{data.error}</Notice>
      )}
      {settings && !settings.ready && (
        <Notice>
          {t('The secure key store needs local setup before you can save a channel.')}
        </Notice>
      )}
      {!data || !settings ? (
        loading ? (
          <Loading label={t('Checking channels…')} />
        ) : null
      ) : (
        <>
          {connected.length > 0 && (
            <section className="channels-group" aria-labelledby="channels-connected">
              <h2 id="channels-connected">{t('Your channels')}</h2>
              {cards(connected)}
            </section>
          )}
          {available.length > 0 && (
            <section className="channels-group" aria-labelledby="channels-available">
              <h2 id="channels-available">
                {connected.length ? t('More') : tc('channels', 'Available')}
              </h2>
              {cards(available)}
            </section>
          )}
        </>
      )}
      <Dialog
        open={Boolean(removing)}
        onOpenChange={(value) => {
          if (!value && !busy) setRemoving(null);
        }}
      >
        <DialogContent
          className="channel-remove-dialog"
          aria-busy={busy}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            document
              .querySelector<HTMLButtonElement>('[data-keep-channel]')
              ?.focus({ preventScroll: true });
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const trigger = removeTrigger.current;
            if (trigger?.isConnected) trigger.focus({ preventScroll: true });
            else
              (
                document.querySelector<HTMLButtonElement>('[data-channel-disconnect]') ??
                page.current?.querySelector<HTMLButtonElement>(
                  `[data-connect-channel="${removeProvider.current}"]`,
                ) ??
                document.querySelector<HTMLElement>('#workspace')
              )?.focus({ preventScroll: true });
          }}
        >
          <DialogTitle>
            {t('Disconnect {name}?', { name: removing === 'whatsapp' ? 'WhatsApp' : 'Telegram' })}
          </DialogTitle>
          <DialogDescription>
            {t('Linkoo will stop receiving messages here. You can connect again later.')}
          </DialogDescription>
          {removeError && <Notice>{removeError}</Notice>}
          <div className="channel-remove-actions">
            <Button
              data-keep-channel
              variant="outline"
              disabled={busy}
              onClick={() => setRemoving(null)}
            >
              {t('Keep connected')}
            </Button>
            <Button variant="destructive" disabled={busy} onClick={() => void disconnect()}>
              {busy ? t('Disconnecting…') : t('Disconnect')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog
        open={Boolean(editing) && !removing}
        onOpenChange={(value) => {
          if (!value && !busy && !resuming) close();
        }}
      >
        <DialogContent
          className={
            managing ? 'channel-wizard app-manage-dialog channel-manage-dialog' : 'channel-wizard'
          }
          {...(managing ? { 'aria-describedby': undefined } : {})}
          onOpenAutoFocus={(event) => {
            if (!managing) return;
            event.preventDefault();
            manageTitle.current?.focus({ preventScroll: true });
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (removing) return;
            const trigger = setupTrigger.current;
            if (trigger?.isConnected) trigger.focus({ preventScroll: true });
            else
              (
                page.current?.querySelector<HTMLElement>(
                  '[data-manage-channel], [data-connect-channel]',
                ) ?? document.querySelector<HTMLElement>('#workspace')
              )?.focus({ preventScroll: true });
          }}
        >
          {managing ? (
            <>
              <div className="dialog-heading app-manage-heading">
                <img src={`/logos/${editing}.svg`} alt="" width={28} height={28} />
                <DialogTitle ref={manageTitle} tabIndex={-1}>
                  {selected?.provider.name}
                </DialogTitle>
              </div>
              <div className="compact-account" data-analytics-private>
                <span className="app-account-avatar" aria-hidden="true">
                  {editing === 'telegram' ? <Bot size={18} /> : <UserRound size={18} />}
                </span>
                <div className="compact-account-details">
                  <span className="compact-account-name">
                    {selected?.setup?.accountName ||
                      selected?.setup?.accountHandle ||
                      t('Your account')}
                  </span>
                  {selected?.setup?.accountName && selected.setup.accountHandle && (
                    <span className="compact-account-email">{selected.setup.accountHandle}</span>
                  )}
                  <span className="app-account-status">
                    <CircleCheck size={12} aria-hidden="true" />
                    {t('Connected')}
                  </span>
                </div>
                <div className="app-account-actions">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="account-disconnect"
                    data-channel-disconnect
                    aria-label={t('Disconnect {name}', { name: selected?.provider.name ?? '' })}
                    title={t('Disconnect {name}', { name: selected?.provider.name ?? '' })}
                    disabled={busy}
                    onClick={() => confirmDisconnect(editing!)}
                  >
                    <Unlink size={16} aria-hidden="true" />
                  </Button>
                </div>
              </div>
              {editing === 'telegram' && (
                <div className="channel-authorized-account" data-analytics-private>
                  <span className="app-account-avatar" aria-hidden="true">
                    <UserRound size={18} />
                  </span>
                  <div className="compact-account-details">
                    <span className="channel-identity-label">{t('Allowed account')}</span>
                    <span className="compact-account-name">
                      {telegramSetup?.pairedUser || t('Your Telegram account')}
                    </span>
                    {telegramSetup?.pairedUsername && (
                      <span className="compact-account-email">
                        @{telegramSetup.pairedUsername.replace(/^@/, '')}
                      </span>
                    )}
                  </div>
                </div>
              )}
              {editing === 'telegram' &&
                !telegramSetup?.managed &&
                (telegramStatus.waiting && pairingUrl ? (
                  <TelegramLink url={pairingUrl} title={t('Scan to link another Telegram account')}>
                    {withNode(
                      t(
                        'Open the bot from the account you want to use and press {start}. It replaces the current account. The code works for 15 minutes.',
                      ),
                      'start',
                      <strong>{tc('telegram', 'Start')}</strong>,
                    )}
                  </TelegramLink>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => void pairingLink('telegram')}
                  >
                    {t('Link another account')}
                  </Button>
                ))}
              {editing === 'telegram' && telegramUrl ? (
                <TelegramChat key={telegramUrl} url={telegramUrl} />
              ) : editing === 'whatsapp' ? (
                <div className="dialog-actions app-manage-actions">
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => {
                      setFields({ connection: 'cloud' });
                      setStep(0);
                      setPolicy(false);
                    }}
                  >
                    {t('Update connection')}
                  </Button>
                </div>
              ) : null}
            </>
          ) : editing === 'telegram' ? (
            <>
              <DialogTitle className="channel-wizard-title">
                <img src="/logos/telegram.svg" alt="" width={24} height={24} />
                {telegramStatus.paired ? 'Telegram' : t('Connect Telegram')}
              </DialogTitle>
              <DialogDescription>
                {t('Linkoo replies only in your private chat with the bot, not in groups.')}
              </DialogDescription>
              <TelegramSetup
                setup={telegramSetup}
                pairingUrl={pairingUrl}
                fields={fields}
                busy={busy || resuming}
                error={error || loadError}
                unavailable={!settings?.ready}
                onField={(name, value) => setFields((current) => ({ ...current, [name]: value }))}
                onVerify={(event) => void submit(event)}
                onNewLink={() => void newTelegramLink()}
              />
              <div className="channel-wizard-actions">
                {telegramSetup?.enabled && (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy || resuming}
                    onClick={() => confirmDisconnect('telegram')}
                  >
                    {t('Disconnect')}
                  </Button>
                )}
                {loadError && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={loading || busy || resuming}
                    onClick={() => void load()}
                  >
                    {loading ? t('Retrying…') : t('Retry loading')}
                  </Button>
                )}
              </div>
            </>
          ) : !whatsappCloud ? (
            <>
              <DialogTitle className="channel-wizard-title">
                <img src="/logos/whatsapp.svg" alt="" width={24} height={24} />
                {whatsappSetupHeading[whatsappStep].title}
              </DialogTitle>
              <DialogDescription>
                {whatsappSetupHeading[whatsappStep].description}
              </DialogDescription>
              <WhatsAppSetup
                setup={channels.find((item) => item.provider.id === 'whatsapp')?.setup}
                busy={busy}
                ready={Boolean(settings?.ready)}
                error={error}
                onSave={async (input) => (await save('whatsapp', input)).ok}
                onRefresh={load}
                onDisconnect={
                  selected?.setup?.managed ? undefined : () => confirmDisconnect('whatsapp')
                }
                onCloud={() => {
                  setFields({ connection: 'cloud' });
                  setPolicy(false);
                  setStep(0);
                }}
                onDone={close}
                onPhone={selected?.setup?.managed ? undefined : () => pairingLink('whatsapp')}
                onStep={setWhatsappStep}
                lastMessageAt={
                  channels.find((item) => item.provider.id === 'whatsapp')?.lastMessageAt
                }
              />
            </>
          ) : (
            <>
              <div className="channel-wizard-heading">
                <img src="/logos/whatsapp.svg" alt="" width={24} height={24} />
                <span>WhatsApp</span>
                <small>
                  {t('Step {step} of {total}', { step: step + 1, total: whatsappSteps.length })}
                </small>
              </div>
              <DialogTitle>{whatsappSteps[step]!()}</DialogTitle>
              <DialogDescription>
                {step === 0
                  ? t('Connect in a few small steps. Linkoo checks your credentials before saving.')
                  : t('Credentials stay in this secure form, outside the conversation.')}
              </DialogDescription>
              {error && <Notice>{error}</Notice>}
              <form onSubmit={(event) => void submit(event)}>
                <div className="channel-wizard-step" key={`${editing}:${step}`}>
                  <ChannelSetupStep
                    step={step}
                    fields={fields}
                    onField={(name, value) =>
                      setFields((current) => ({ ...current, [name]: value }))
                    }
                    policy={policy}
                    onPolicy={setPolicy}
                  />
                </div>
                <div className="channel-wizard-actions">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => (step ? setStep((value) => value - 1) : close())}
                  >
                    {step ? <ArrowLeft size={16} /> : null}
                    {step ? t('Back') : t('Cancel')}
                  </Button>
                  <Button type="submit" disabled={busy}>
                    {busy
                      ? t('Verifying…')
                      : step === whatsappSteps.length - 1
                        ? t('Verify and save')
                        : t('Continue')}
                    {!busy && step < whatsappSteps.length - 1 && <ArrowRight size={16} />}
                  </Button>
                </div>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
