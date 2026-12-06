import { useState } from 'react';
import { DataSharing } from '../../../components/data-sharing';
import { Rise } from '../../../components/motion';
import { Button } from '../../../components/ui';
import { errorMessage } from '../../../lib/api';
import type { StepProps } from '..';
import { Bubble, Footer, Messages, useReveal, type RevealStep } from '../motion';
import { t } from '../../../../shared/i18n';

export function Privacy({ arrived, onNext, onBack, nextLabel, traces, usageShared }: StepProps) {
  const items = [
    ...(traces
      ? [
          <Bubble>{t('Will you help make me better?')}</Bubble>,
          <Bubble>
            {t(
              'I can send our conversations, including what I read and do, so the team can see where I go wrong. I remove the personal details I can recognize first. Kept 14 days, never used to train AI.',
            )}
          </Bubble>,
        ]
      : []),
    ...(usageShared
      ? [
          <Bubble>
            {traces
              ? t(
                  'I also share basic usage data, including your About you choices and the screens you open, but never your messages or screen recordings. You can turn it off in Settings.',
                )
              : t(
                  'I share basic usage data, including your About you choices and the screens you open, but never your messages or screen recordings. You can turn it off in Settings.',
                )}
          </Bubble>,
        ]
      : []),
  ];
  const sequence: RevealStep[] = [
    { typing: 450 },
    ...items.slice(1).map(() => ({ wait: 200 })),
    { wait: 200 },
  ];
  const { revealed, typing, done, skip } = useReveal(sequence, {
    enabled: arrived === 'forward',
  });
  const [saving, setSaving] = useState<boolean | null>(null);
  const [error, setError] = useState('');
  async function choose(value: boolean) {
    if (!traces || saving !== null) return;
    setSaving(value);
    setError('');
    try {
      await traces.onChange(value);
      onNext();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setSaving(null);
    }
  }
  return (
    <section className="ob-step ob-privacy" onClick={done ? undefined : skip}>
      <Messages revealed={revealed} typing={typing} items={items} />
      <Rise show={done} className="ob-choices">
        <DataSharing
          className="ob-link ob-data-sharing"
          usage={Boolean(usageShared)}
          traces={traces?.enabled}
        />
        {traces ? (
          <>
            <Button
              variant="secondary"
              disabled={saving !== null}
              aria-busy={saving === false}
              onClick={() => void choose(false)}
            >
              {t('Not now')}
            </Button>
            <Button
              disabled={saving !== null}
              aria-busy={saving === true}
              onClick={() => void choose(true)}
            >
              {t('Share traces')}
            </Button>
          </>
        ) : (
          <Button onClick={onNext}>{nextLabel ?? t('Continue')}</Button>
        )}
        {error && (
          <p className="ob-choices-error" role="alert" data-analytics-private>
            {error}
          </p>
        )}
      </Rise>
      <Footer onBack={onBack} busy={saving !== null} />
    </section>
  );
}
