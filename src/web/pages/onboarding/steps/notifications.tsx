import { useNotificationChoice } from '../../../components/browser-notifications';
import { useDesktopSettings } from '../../../components/desktop-settings';
import { Ellipsis, X } from '../../../components/icons';
import { Rise } from '../../../components/motion';
import { useNativePushChoice } from '../../../components/native-push-settings';
import { Button } from '../../../components/ui';
import { isNativeApp } from '../../../lib/native-app';
import { useNativePush } from '../../../lib/native-push';
import { desktopSettingsAvailable } from '../../../lib/desktop';
import type { StepProps } from '..';
import { Bubble, Footer, Messages, useReveal, type RevealStep } from '../motion';
import { t } from '../../../../shared/i18n';

type Choice = {
  on: boolean;
  retry?: boolean;
  tab?: boolean;
  busy: boolean;
  error: string;
  enable(): Promise<unknown>;
  dismiss(): void;
};

const sequence: RevealStep[] = [{ typing: 450 }, { wait: 200 }];
function sample() {
  return t('Your morning brief is ready: 3 calls today, the first at 9:30 with Maya.');
}

function SampleBanner() {
  if (/Win/.test(navigator.platform))
    return (
      <div className="ob-notify-banner" data-platform="windows" aria-hidden="true">
        <span className="ob-notify-app">
          <img src="/nod-logo.png" alt="" />
          <span>Linkoo</span>
          <Ellipsis size={14} />
          <X size={14} />
        </span>
        <span className="ob-notify-content">
          <img src="/nod-logo.png" alt="" />
          <span className="ob-notify-text">
            <strong>Linkoo</strong>
            <span>{sample()}</span>
          </span>
        </span>
      </div>
    );
  return (
    <div className="ob-notify-banner" aria-hidden="true">
      <img src="/nod-logo.png" alt="" />
      <div className="ob-notify-text">
        <span className="ob-notify-head">
          <strong>Linkoo</strong>
          <span>{t('now')}</span>
        </span>
        <span>{sample()}</span>
      </div>
    </div>
  );
}

export function Notifications(props: StepProps) {
  if (isNativeApp()) return <NativeNotifications {...props} />;
  return desktopSettingsAvailable() ? (
    <DesktopNotifications {...props} />
  ) : (
    <BrowserNotifications {...props} />
  );
}

function DesktopNotifications(props: StepProps) {
  const native = useDesktopSettings();
  return (
    <NotificationsStep
      {...props}
      choice={{
        on: Boolean(native.settings?.notifications),
        retry: !native.settings,
        busy: native.busy || native.loading,
        error: native.error,
        enable: () =>
          native.settings ? native.save({ notifications: true }).catch(() => {}) : native.refresh(),
        dismiss() {},
      }}
    />
  );
}

function NativeNotifications(props: StepProps) {
  useNativePush(props.ownerId);
  const native = useNativePushChoice(props.ownerId);
  return (
    <NotificationsStep
      {...props}
      choice={{
        on: native.on,
        busy: native.busy,
        error: native.denied
          ? t('Notifications are off for Linkoo in iOS. Turn them on in Settings > Notifications.')
          : native.error,
        enable: native.enable,
        dismiss() {},
      }}
    />
  );
}

function BrowserNotifications(props: StepProps) {
  const browser = useNotificationChoice(props.ownerId);
  return (
    <NotificationsStep
      {...props}
      choice={{
        on: browser.enabled,
        tab: true,
        busy: browser.busy,
        error: browser.error,
        enable: () => browser.change(true),
        dismiss: browser.dismiss,
      }}
    />
  );
}

function NotificationsStep({
  arrived,
  onNext,
  onBack,
  onSkip,
  choice,
}: StepProps & { choice: Choice }) {
  const { revealed, typing, done, skip } = useReveal(sequence, {
    enabled: arrived === 'forward',
  });
  return (
    <section className="ob-step ob-notifications" onClick={done ? undefined : skip}>
      <Messages
        revealed={revealed}
        typing={typing}
        items={[
          <Bubble>
            {t(
              'I keep working when you step away, on longer tasks and the jobs you schedule. Can I let you know when something’s ready?',
            )}
          </Bubble>,
        ]}
      />
      <Rise show={done} className="ob-notify">
        <SampleBanner />
      </Rise>
      <Rise show={done} className="ob-choices">
        {choice.on ? (
          <Button autoFocus onClick={onNext}>
            {t('Continue')}
          </Button>
        ) : (
          <>
            <Button
              variant="secondary"
              disabled={choice.busy}
              onClick={() => {
                choice.dismiss();
                onSkip?.();
                onNext();
              }}
            >
              {t('Not now')}
            </Button>
            <Button
              disabled={choice.busy}
              aria-busy={choice.busy}
              onClick={() => void choice.enable()}
            >
              {choice.retry ? t('Try again') : t('Turn on notifications')}
            </Button>
          </>
        )}
        {choice.error ? (
          <p className="ob-choices-error" role="alert" data-analytics-private>
            {choice.error}
          </p>
        ) : (
          <p className="ob-notify-note">
            {choice.on ? t('Notifications are on.') : t('No sound.')}
            {choice.tab && <> {t('Keep this tab open.')}</>} {t('Change it anytime in Settings.')}
          </p>
        )}
      </Rise>
      <Footer onBack={onBack} busy={choice.busy} />
    </section>
  );
}
