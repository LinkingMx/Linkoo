import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import type { ChannelLinkStatus, ChannelSetupSummary } from '../../shared/contracts';
import { api, errorMessage } from '../lib/api';
import { Check, LoaderCircle } from './icons';
import { Button, Checkbox, Notice } from './ui';
import { t } from '../../shared/i18n';

export type WhatsAppSetupStep = 'start' | 'link' | 'linked' | 'hello' | 'done' | 'reconnect';

function rich(text: string, slots: Record<string, ReactNode> = {}) {
  return text.split(/(<b>.*?<\/b>|\{\w+\})/).map((part, index) => {
    const bold = /^<b>(.*)<\/b>$/.exec(part);
    if (bold) return <strong key={index}>{bold[1]}</strong>;
    const slot = /^\{(\w+)\}$/.exec(part);
    if (slot && slot[1] in slots) return <Fragment key={index}>{slots[slot[1]]}</Fragment>;
    return part;
  });
}

const linking = {
  get title() {
    return t('Connect WhatsApp');
  },
  get description() {
    return t('Step 1 of 2 · Link your WhatsApp');
  },
};
const linked = {
  get title() {
    return t('WhatsApp is linked');
  },
  get description() {
    return t('Keep Linkoo running to receive messages.');
  },
};
export const whatsappSetupHeading: Record<
  WhatsAppSetupStep,
  { title: string; description: string }
> = {
  start: linking,
  link: linking,
  linked: linking,
  hello: {
    get title() {
      return t('WhatsApp is linked');
    },
    get description() {
      return t('Step 2 of 2 · Say hi to Linkoo');
    },
  },
  done: linked,
  reconnect: {
    get title() {
      return 'WhatsApp';
    },
    get description() {
      return t('Keep Linkoo running to receive messages.');
    },
  },
};

function Viewfinder({ done, children }: { done: boolean; children: ReactNode }) {
  return (
    <div className="whatsapp-viewfinder" data-done={done || undefined}>
      <i data-corner="top-left" aria-hidden="true" />
      <i data-corner="top-right" aria-hidden="true" />
      <i data-corner="bottom-left" aria-hidden="true" />
      <i data-corner="bottom-right" aria-hidden="true" />
      <div className="whatsapp-viewfinder-code">
        {done ? (
          <span className="whatsapp-viewfinder-check">
            <Check size={40} aria-hidden="true" />
          </span>
        ) : (
          children
        )}
      </div>
    </div>
  );
}

function Waiting({ children }: { children: ReactNode }) {
  return (
    <p className="whatsapp-pill" role="status">
      <LoaderCircle className="whatsapp-spinner" size={16} aria-hidden="true" />
      {children}
    </p>
  );
}

export function WhatsAppSetup({
  setup,
  busy,
  ready,
  error,
  onSave,
  onRefresh,
  onCloud,
  onDone,
  onDisconnect,
  onPhone,
  onStep,
  lastMessageAt,
}: {
  setup?: ChannelSetupSummary;
  busy: boolean;
  ready: boolean;
  error: string;
  onSave(input: { mode: 'linked'; policyConfirmed: true }): Promise<boolean>;
  onRefresh(): Promise<unknown>;
  onCloud?(): void;
  onDone(): void;
  onDisconnect?(): void;
  onPhone?(): Promise<string | null>;
  onStep?(step: WhatsAppSetupStep): void;
  lastMessageAt?: string | null;
}) {
  const [policy, setPolicy] = useState(false);
  const [phoneUrl, setPhoneUrl] = useState<string | null>(null);
  const [link, setLink] = useState<ChannelLinkStatus>();
  const [failure, setFailure] = useState('');
  const [restarting, setRestarting] = useState(false);
  const [stuck, setStuck] = useState(false);
  const [justLinked, setJustLinked] = useState(false);
  const [pairing, setPairing] = useState(false);
  const [sawPairing, setSawPairing] = useState(false);
  const currentLink = useRef<ChannelLinkStatus | undefined>(undefined);
  const visible = useRef(false);
  const restartPending = useRef(false);
  const revision = useRef(0);
  const sawCode = useRef(false);
  const saved = Boolean(setup?.enabled && setup.mode === 'linked');
  async function cancel(link?: ChannelLinkStatus) {
    if (setup?.managed) return;
    if (!link?.pairingId || link.state === 'connected') return;
    await api('/api/channel-settings/whatsapp/pairing', {
      method: 'DELETE',
      body: JSON.stringify({ pairingId: link.pairingId }),
    })
      .then(() => onRefresh())
      .catch(() => {});
  }
  useEffect(() => {
    if (!saved) return;
    visible.current = true;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      const version = revision.current;
      try {
        if (restartPending.current) return;
        const next = await api<ChannelLinkStatus>('/api/channel-settings/whatsapp/pairing', {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]),
          cache: 'no-store',
        });
        if (controller.signal.aborted || restartPending.current || version !== revision.current)
          return;
        setLink(next);
        setFailure('');
        if (next.state === 'connected' && currentLink.current?.state !== 'connected')
          void onRefresh();
        currentLink.current = next;
      } catch (cause) {
        if (!controller.signal.aborted && !restartPending.current && version === revision.current) {
          setLink((current) => (current ? { ...current, qr: undefined } : current));
          setFailure(errorMessage(cause));
        }
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(() => void poll(), 2000);
      }
    }
    void poll();
    return () => {
      visible.current = false;
      controller.abort();
      clearTimeout(timer);
      void cancel(currentLink.current);
    };
  }, [saved]);

  const state = link?.state ?? setup?.connectionState ?? 'connecting';
  const hasAccount = state === 'connected' || Boolean(link?.accountHandle || setup?.accountHandle);
  const canRestart = state === 'failed' || state === 'expired' || state === 'logged_out' || stuck;

  useEffect(() => {
    setStuck(false);
    if (state === 'awaiting_scan') sawCode.current = true;
    if (state === 'connected' && sawCode.current) {
      sawCode.current = false;
      setJustLinked(true);
    }
    if (state !== 'disconnected') return;
    const timer = setTimeout(() => setStuck(true), 20_000);
    return () => clearTimeout(timer);
  }, [state]);

  useEffect(() => {
    if (!justLinked) return;
    const timer = setTimeout(() => setJustLinked(false), 1500);
    return () => clearTimeout(timer);
  }, [justLinked]);

  useEffect(() => {
    const expiresAt = link?.expiresAt;
    if (!link?.qr || !expiresAt) return;
    const timer = setTimeout(
      () => {
        setLink((current) =>
          current?.expiresAt === expiresAt ? { ...current, qr: undefined } : current,
        );
      },
      Math.max(0, Date.parse(expiresAt) - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [link?.qr, link?.expiresAt]);

  const waitingPhone = Boolean(
    setup?.pairingExpiresAt && Date.parse(setup.pairingExpiresAt) > Date.now(),
  );
  useEffect(() => {
    if (pairing && waitingPhone) setSawPairing(true);
  }, [pairing, waitingPhone]);
  const paired = pairing && sawPairing && !setup?.pairingExpiresAt;
  const pairingExpired = pairing && sawPairing && !waitingPhone && !paired;

  const step: WhatsAppSetupStep = !saved
    ? 'start'
    : justLinked
      ? 'linked'
      : state === 'connected'
        ? (lastMessageAt &&
            (!link?.linkedAt || Date.parse(lastMessageAt) >= Date.parse(link.linkedAt))) ||
          paired
          ? 'done'
          : 'hello'
        : hasAccount
          ? 'reconnect'
          : 'link';
  useLayoutEffect(() => onStep?.(step), [step]);

  async function restart() {
    const pairingId = currentLink.current?.pairingId;
    if (busy || restartPending.current || !pairingId) return;
    restartPending.current = true;
    revision.current++;
    setRestarting(true);
    setLink((current) => (current ? { ...current, qr: undefined } : current));
    try {
      const next = await api<ChannelLinkStatus>('/api/channel-settings/whatsapp/pairing', {
        method: 'POST',
        body: JSON.stringify({ pairingId }),
      });
      currentLink.current = next;
      if (!visible.current) {
        await cancel(next);
        return;
      }
      setLink(next);
      setFailure('');
      await onRefresh();
    } catch (cause) {
      if (visible.current) setFailure(errorMessage(cause));
    } finally {
      restartPending.current = false;
      if (visible.current) setRestarting(false);
    }
  }

  const accountName = link?.accountName || setup?.accountName || t('your WhatsApp account');
  const accountHandle = link?.accountHandle || setup?.accountHandle;
  const linkedNumber = accountHandle?.replace(/^\+/, '');
  const chatUrl =
    linkedNumber && /^\d{7,15}$/.test(linkedNumber) ? `https://wa.me/${linkedNumber}` : undefined;
  async function pairPhone() {
    if (!onPhone) return;
    setPairing(true);
    setSawPairing(false);
    setPhoneUrl(await onPhone());
  }
  const qr = link?.qr && link.expiresAt && Date.parse(link.expiresAt) > Date.now() ? link.qr : '';
  const rescan = Boolean(qr && state === 'awaiting_scan' && link?.rescan);
  const problem = canRestart
    ? (link?.error ??
      (state === 'expired'
        ? t('The QR setup expired. Start again to get a new code.')
        : state === 'logged_out'
          ? t('WhatsApp signed out this device. Link the account again.')
          : t('WhatsApp could not connect. Check your connection, then try again.')))
    : '';
  const startAgain = canRestart && (
    <Button
      type="button"
      onClick={() => void restart()}
      disabled={busy || restarting || !link?.pairingId}
    >
      {restarting ? t('Preparing connection…') : t('Start again')}
    </Button>
  );
  const footer = (
    <div className="whatsapp-setup-footer">
      <span>
        {step === 'done' && (
          <>
            {t('Linkoo’s number')}
            <br />
            <strong>{accountHandle}</strong> · {accountName}
          </>
        )}
      </span>
      {onDisconnect && (
        <Button type="button" variant="ghost" disabled={busy || restarting} onClick={onDisconnect}>
          {t('Disconnect')}
        </Button>
      )}
      <Button type="button" onClick={onDone}>
        {t('Done')}
      </Button>
    </div>
  );

  return (
    <div className="channel-wizard-step whatsapp-setup" data-analytics-private>
      {(error || failure) && <Notice>{error || failure}</Notice>}
      {step === 'start' ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (policy) void onSave({ mode: 'linked', policyConfirmed: true });
          }}
        >
          <p>
            {rich(
              t(
                '<b>How it works.</b> Linkoo links to your WhatsApp the way WhatsApp Web does. You then chat with Linkoo in <b>Message yourself</b>, the chat with your own number.',
              ),
            )}
          </p>
          <p>
            {rich(
              t(
                '<b>Good to know.</b> Your phone won’t notify you when Linkoo replies there. If you want notifications, link a second number instead.',
              ),
            )}
          </p>
          <label className="channel-policy whatsapp-consent">
            <Checkbox
              checked={policy}
              required
              disabled={busy}
              onChange={(event) => setPolicy(event.target.checked)}
            />
            <span>
              {rich(
                t(
                  'WhatsApp doesn’t officially support this kind of link, so there’s a small risk your account gets restricted. I accept this and the {terms}.',
                ),
                {
                  terms: (
                    <a
                      href="https://www.whatsapp.com/legal/terms-of-service"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {t('WhatsApp terms')}
                    </a>
                  ),
                },
              )}
            </span>
          </label>
          <div className="channel-wizard-actions">
            <Button type="submit" disabled={busy || !ready || !policy}>
              {busy ? t('Preparing connection…') : t('Show QR code')}
            </Button>
          </div>
          {onCloud && (
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onCloud}>
              {t('Use Meta Cloud API instead')}
            </Button>
          )}
        </form>
      ) : step === 'link' || step === 'linked' ? (
        <>
          <ol className="whatsapp-link-steps" data-done={step === 'linked' || undefined}>
            <li>
              <span className="whatsapp-step-marker">
                {step === 'linked' ? <Check size={14} aria-hidden="true" /> : 1}
              </span>
              <span>{t('Open WhatsApp on your phone.')}</span>
            </li>
            <li>
              <span className="whatsapp-step-marker">
                {step === 'linked' ? <Check size={14} aria-hidden="true" /> : 2}
              </span>
              <div>
                {rich(t('Go to <b>Linked devices</b>.'))}
                <dl className="whatsapp-paths">
                  <dt>iPhone</dt>
                  <dd>{t('Settings → Linked Devices')}</dd>
                  <dt>Android</dt>
                  <dd>{t('Three-dot menu → Linked devices')}</dd>
                </dl>
              </div>
            </li>
            <li>
              <span className="whatsapp-step-marker">
                {step === 'linked' ? <Check size={14} aria-hidden="true" /> : 3}
              </span>
              <span>{rich(t('Tap <b>Link a device</b> and scan this code.'))}</span>
            </li>
          </ol>
          <section
            className="whatsapp-panel"
            data-done={step === 'linked' || undefined}
            data-attention={rescan || undefined}
          >
            <Viewfinder done={step === 'linked'}>
              {qr && state === 'awaiting_scan' ? (
                <QRCodeSVG
                  className="whatsapp-qr"
                  value={qr}
                  size={128}
                  marginSize={0}
                  level="M"
                  title={t('Link WhatsApp to Linkoo')}
                />
              ) : (
                <LoaderCircle className="whatsapp-spinner" size={28} aria-hidden="true" />
              )}
            </Viewfinder>
            {step === 'linked' ? (
              <p className="whatsapp-pill" role="status">
                {t('Linked as {name}', { name: accountName })}
              </p>
            ) : problem ? (
              <p className="whatsapp-pill" role="status">
                {problem}
              </p>
            ) : rescan ? (
              <p className="whatsapp-pill" role="status" data-attention>
                {t('WhatsApp asked to scan again. Scan this new code.')}
              </p>
            ) : (
              <Waiting>
                {qr && state === 'awaiting_scan'
                  ? t('Waiting for you to scan…')
                  : sawCode.current
                    ? t('Linking your WhatsApp…')
                    : t('Connecting to WhatsApp…')}
              </Waiting>
            )}
          </section>
          {step === 'linked' ? (
            <p className="whatsapp-setup-hint">{t('Moving on to step 2…')}</p>
          ) : startAgain ? (
            <div className="channel-wizard-actions">{startAgain}</div>
          ) : (
            link?.pairingId && (
              <p className="whatsapp-setup-hint">{t('Closing this window cancels setup.')}</p>
            )
          )}
        </>
      ) : step === 'hello' || step === 'done' ? (
        <>
          {step === 'hello' && (
            <div className="whatsapp-number">
              <span>
                <strong>{t('Linkoo’s number:')}</strong> {accountHandle} · {accountName}
              </span>
              {onPhone && !pairing && (
                <span>
                  {t('Not your own number?')}{' '}
                  <button type="button" disabled={busy} onClick={() => void pairPhone()}>
                    {t('Pair your phone')}
                  </button>
                </span>
              )}
            </div>
          )}
          <section className="whatsapp-panel" data-done={step === 'done' || undefined}>
            <h3>
              {step === 'hello'
                ? pairing
                  ? t('Pair your phone')
                  : t('Now say hi to Linkoo')
                : paired
                  ? t('Your phone is paired')
                  : t('Linkoo got your message')}
            </h3>
            <Viewfinder done={step === 'done'}>
              {(pairing ? phoneUrl : chatUrl) ? (
                <QRCodeSVG
                  className="whatsapp-qr"
                  value={(pairing ? phoneUrl : chatUrl)!}
                  size={128}
                  marginSize={0}
                  level="H"
                  title={
                    pairing
                      ? t('Pair your phone with Linkoo')
                      : t('Open your Linkoo chat in WhatsApp')
                  }
                  imageSettings={{ src: '/favicon.svg', height: 32, width: 32, excavate: true }}
                />
              ) : (
                <LoaderCircle className="whatsapp-spinner" size={28} aria-hidden="true" />
              )}
            </Viewfinder>
            {step === 'done' ? (
              paired ? (
                <p>
                  {rich(
                    t(
                      'Linkoo replies from <b>{handle}</b>, so you get notifications like any other chat.',
                      { handle: accountHandle ?? '' },
                    ),
                  )}
                </p>
              ) : (
                <p>
                  {rich(t('You’re all set. Keep chatting with Linkoo in <b>Message yourself</b>.'))}
                </p>
              )
            ) : (
              <>
                <ol className="whatsapp-hello-steps">
                  <li>
                    <span>1</span>
                    {t('Scan with camera')}
                  </li>
                  <li>
                    <span>2</span>
                    {pairing ? t('Send the code') : t('Open WhatsApp')}
                  </li>
                  <li>
                    <span>3</span>
                    {pairing ? t('Chat with Linkoo') : t('Send “hi”')}
                  </li>
                </ol>
                {pairingExpired ? (
                  <p className="whatsapp-pill" role="status">
                    {t('The code expired')}
                  </p>
                ) : (
                  <Waiting>
                    {pairing ? t('Waiting for your phone…') : t('Waiting for your message…')}
                  </Waiting>
                )}
              </>
            )}
          </section>
          {step === 'hello' && pairing ? (
            <p className="whatsapp-setup-hint">
              {t('Scan with the phone you’ll chat from. The code works for 15 minutes.')}
              <br />
              {pairingExpired && (
                <>
                  <button type="button" disabled={busy} onClick={() => void pairPhone()}>
                    {t('Get a new code')}
                  </button>
                  {' · '}
                </>
              )}
              <button type="button" onClick={() => setPairing(false)}>
                {t('Using your own number? Go back')}
              </button>
            </p>
          ) : (
            chatUrl &&
            (step === 'done' ? (
              <a className="whatsapp-setup-link" href={chatUrl} target="_blank" rel="noreferrer">
                {t('Open WhatsApp on your computer')}
              </a>
            ) : (
              <p className="whatsapp-setup-hint">
                {rich(
                  t('You can also say hi in <b>Message yourself</b> on your phone or {computer}.'),
                  {
                    computer: (
                      <a href={chatUrl} target="_blank" rel="noreferrer">
                        {t('open WhatsApp on your computer')}
                      </a>
                    ),
                  },
                )}
              </p>
            ))
          )}
          {step === 'done' &&
            !paired &&
            (phoneUrl && waitingPhone ? (
              <div className="whatsapp-setup-phone">
                <div className="whatsapp-setup-qr">
                  <QRCodeSVG
                    value={phoneUrl}
                    size={152}
                    marginSize={4}
                    level="M"
                    title={t('Open WhatsApp on your other phone')}
                  />
                </div>
                <p>
                  {t(
                    'Scan with your other phone and send the message that opens. The code works for 15 minutes.',
                  )}
                </p>
              </div>
            ) : (
              <>
                {setup?.pairedUser && <p>{t('Also from {name}.', { name: setup.pairedUser })}</p>}
                {onPhone && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={async () => setPhoneUrl(await onPhone())}
                  >
                    {t('Write from another phone')}
                  </Button>
                )}
              </>
            ))}
          {footer}
        </>
      ) : (
        <>
          <div className="whatsapp-connected-identity">
            <strong>{accountName}</strong>
            {accountHandle && <span>{accountHandle}</span>}
          </div>
          {problem ? (
            <Notice>{problem}</Notice>
          ) : (
            <Waiting>
              {state === 'disconnected'
                ? (link?.error ?? t('WhatsApp is disconnected. Linkoo is trying to connect again.'))
                : t('Connecting to WhatsApp…')}
            </Waiting>
          )}
          <div className="channel-wizard-actions">
            {onDisconnect && (
              <Button
                type="button"
                variant="ghost"
                disabled={busy || restarting}
                onClick={onDisconnect}
              >
                {t('Disconnect')}
              </Button>
            )}
            {startAgain}
          </div>
        </>
      )}
    </div>
  );
}
