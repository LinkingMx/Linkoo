import { useCallback, useEffect, useId, useState } from 'react';
import type { VoiceLiveStatus, VoiceLiveVoice } from '../../shared/voice-live';
import { api, errorMessage, post } from '../lib/api';
import { SearchPicker } from './search-picker';
import { Button, Notice } from './ui';

const pollMs = 3000;

export function VoiceLiveSettings() {
  const id = useId();
  const [status, setStatus] = useState<VoiceLiveStatus | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const state = status?.account.state;

  const load = useCallback(async () => {
    try {
      setStatus(await api<VoiceLiveStatus>('/api/voice/live'));
      setError('');
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (state !== 'signing_in') return;
    const timer = window.setInterval(() => void load(), pollMs);
    return () => window.clearInterval(timer);
  }, [state, load]);

  async function run(action: () => Promise<VoiceLiveStatus | void>) {
    setBusy(true);
    setError('');
    try {
      const next = await action();
      if (next) setStatus(next);
      else await load();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  if (!status && !error) return null;
  const account = status?.account;
  return (
    <div className="live-call-section" aria-labelledby={`${id}-title`} role="group">
      <div className="account-preference-row">
        <span id={`${id}-title`}>Live voice</span>
        <span className="field-hint">
          {!status
            ? 'Unavailable'
            : !status.enabled
              ? 'Turned off on this server'
              : account?.state === 'ready'
                ? [account.email, account.plan].filter(Boolean).join(' · ') || 'Signed in'
                : account?.state === 'signing_in'
                  ? 'Waiting for sign-in'
                  : account?.state === 'unavailable'
                    ? (account.reason ?? 'Unavailable')
                    : 'Signed out'}
        </span>
      </div>
      {status?.enabled && account?.state === 'signed_out' && (
        <div className="live-call-section-actions">
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => void run(() => post<VoiceLiveStatus>('/api/voice/live/account/sign-in'))}
          >
            Sign in with ChatGPT
          </Button>
        </div>
      )}
      {status?.enabled && account?.state === 'signing_in' && (
        <>
          <p className="field-hint">
            {account.verificationUrl ? (
              <>
                Open{' '}
                <a href={account.verificationUrl} target="_blank" rel="noreferrer noopener">
                  {account.verificationUrl}
                </a>{' '}
                and enter this code.
              </>
            ) : (
              'Preparing your sign-in code…'
            )}
          </p>
          {account.userCode && (
            <div className="live-call-code">
              <code aria-label="Sign-in code">{account.userCode}</code>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  void navigator.clipboard
                    ?.writeText(account.userCode ?? '')
                    .then(() => setCopied(true))
                    .catch(() => setCopied(false));
                }}
              >
                {copied ? 'Copied' : 'Copy code'}
              </Button>
            </div>
          )}
          <div className="live-call-section-actions">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() =>
                void run(() => post<VoiceLiveStatus>('/api/voice/live/account/cancel'))
              }
            >
              Cancel
            </Button>
          </div>
        </>
      )}
      {status?.enabled && account?.state === 'ready' && (
        <>
          <div className="account-preference-row">
            <span id={`${id}-voice`}>Call voice</span>
            <div className="voice-settings-choice">
              <SearchPicker
                labelledBy={`${id}-voice`}
                value={status.voice}
                disabled={busy}
                onChange={(voice) =>
                  void run(async () => {
                    await api('/api/voice/live/voice', {
                      method: 'PUT',
                      body: JSON.stringify({ voice: voice as VoiceLiveVoice }),
                    });
                    return { ...status, voice: voice as VoiceLiveVoice };
                  })
                }
                options={status.voices.map((voice) => ({ value: voice, label: voice }))}
                labels={{
                  choose: 'Choose call voice',
                  search: 'Search voices',
                  placeholder: 'Search voices',
                  clear: 'Clear voice search',
                  list: 'Call voices',
                  empty: 'No voices found.',
                }}
              />
            </div>
          </div>
          <div className="live-call-section-actions">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() =>
                void run(() => post<VoiceLiveStatus>('/api/voice/live/account/sign-out'))
              }
            >
              Sign out
            </Button>
          </div>
        </>
      )}
      {error && <Notice>{error}</Notice>}
    </div>
  );
}
