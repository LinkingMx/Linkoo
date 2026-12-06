import { useEffect, useState } from 'react';
import { t } from '../../shared/i18n';
import { errorMessage } from '../lib/api';
import {
  disableNativePush,
  fetchPushStatus,
  requestNativePush,
  sendPushTest,
  setPushPreview,
  useNativePushState,
  type PushStatus,
} from '../lib/native-push';
import { Button, Notice, Switch } from './ui';

export function useNativePushChoice(ownerId: string) {
  const state = useNativePushState();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const on = state.permission === 'granted' && Boolean(state.device);
  const denied = state.permission === 'denied';
  useEffect(() => {
    if (!busy) return;
    if (on || denied) {
      setBusy(false);
      return;
    }
    const timer = setTimeout(() => setBusy(false), 10000);
    return () => clearTimeout(timer);
  }, [busy, on, denied]);
  function enable() {
    setError('');
    setBusy(true);
    requestNativePush(ownerId);
    return Promise.resolve();
  }
  async function disable() {
    setError('');
    setBusy(true);
    try {
      await disableNativePush(ownerId);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }
  return { on, denied, device: state.device, busy, error, enable, disable, setError };
}

export function NativePushSettings({ ownerId }: { ownerId: string }) {
  const choice = useNativePushChoice(ownerId);
  const [status, setStatus] = useState<PushStatus | null>(null);
  const [testing, setTesting] = useState(false);
  const [sent, setSent] = useState(false);
  const deviceId = choice.device?.id;
  useEffect(() => {
    let active = true;
    fetchPushStatus()
      .then((next) => active && setStatus(next))
      .catch(() => active && setStatus(null));
    return () => {
      active = false;
    };
  }, [deviceId]);
  const preview = status?.devices.find((device) => device.id === deviceId)?.preview ?? false;
  async function changePreview(next: boolean) {
    if (!choice.device) return;
    choice.setError('');
    try {
      await setPushPreview(choice.device, next);
      setStatus(
        (current) =>
          current && {
            ...current,
            devices: current.devices.map((device) =>
              device.id === deviceId ? { ...device, preview: next } : device,
            ),
          },
      );
    } catch (cause) {
      choice.setError(errorMessage(cause));
    }
  }
  async function test() {
    choice.setError('');
    setSent(false);
    setTesting(true);
    try {
      await sendPushTest();
      setSent(true);
    } catch (cause) {
      choice.setError(errorMessage(cause));
    } finally {
      setTesting(false);
    }
  }
  if (status && !status.available)
    return (
      <section className="account-region" aria-label={t('Notifications')}>
        <span>{t('Notifications')}</span>
        <p className="field-hint">{t('Notifications aren’t set up on this server.')}</p>
      </section>
    );
  return (
    <section className="account-region" aria-label={t('Notifications')}>
      <div className="account-preference-row">
        <span>{t('Notifications on this iPhone')}</span>
        <Switch
          checked={choice.on}
          disabled={choice.busy || choice.denied}
          aria-label={t('Notifications on this iPhone')}
          onCheckedChange={(enabled) => void (enabled ? choice.enable() : choice.disable())}
        />
      </div>
      <p className="field-hint">
        {choice.denied
          ? t('Notifications are off for Linkoo in iOS. Turn them on in Settings > Notifications.')
          : choice.on
            ? t('You’ll get a notification when Linkoo needs you or finishes something.')
            : t('Get notified when Linkoo needs you or finishes something.')}
      </p>
      {choice.on && (
        <>
          <div className="account-preference-row">
            <span>{t('Show message text')}</span>
            <Switch
              checked={preview}
              aria-label={t('Show message text')}
              onCheckedChange={(next) => void changePreview(next)}
            />
          </div>
          <p className="field-hint">{t('The text goes through Apple’s servers.')}</p>
          <div className="account-settings-actions">
            <Button size="sm" variant="outline" disabled={testing} onClick={() => void test()}>
              {t('Send test notification')}
            </Button>
          </div>
          {sent && <p className="field-hint">{t('Test notification sent.')}</p>}
        </>
      )}
      {choice.error && <Notice>{choice.error}</Notice>}
    </section>
  );
}
