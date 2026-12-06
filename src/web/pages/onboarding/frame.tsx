import type { ReactNode, Ref } from 'react';
import { Bug } from '../../components/icons';
import { onboardingSteps, type OnboardingStep } from '../../../shared/onboarding';
import { NodGlyph } from '../../components/motion';
import { Button } from '../../components/ui';
import { brandCredit, showReportBug, supportUrl } from '../../../shared/brand.ts';
import { t } from '../../../shared/i18n';

function stepName(step: OnboardingStep) {
  const names: Record<OnboardingStep, string> = {
    welcome: t('Welcome to Linkoo'),
    about: t('About you'),
    email: t('Connect your email'),
    brain: t('Connect an AI provider'),
    notifications: t('Notifications'),
    privacy: t('Help improve Linkoo'),
    join: t('Stay up to date'),
  };
  return names[step];
}

export function OnboardingFrame({
  step,
  steps = onboardingSteps,
  mainRef,
  footer,
  children,
}: {
  step: OnboardingStep;
  steps?: readonly OnboardingStep[];
  onFeedback?(): void;
  mainRef?: Ref<HTMLElement>;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const welcome = step === 'welcome';
  const progressSteps = steps.filter((item) => item !== 'welcome');
  const index = progressSteps.findIndex((item) => item === step);
  return (
    <div className="ob" data-step={step}>
      {!welcome && (
        <header className="ob-header">
          <div className="ob-brand">
            <NodGlyph mode="still" />
            <span className="ob-brand-word">Linkoo</span>
            <span className="ob-brand-credit">{brandCredit}</span>
          </div>
          <div
            className="ob-dots"
            role="img"
            aria-label={t('Step {current} of {total}', {
              current: index + 1,
              total: progressSteps.length,
            })}
          >
            {progressSteps.map((dot, at) => (
              <span
                key={dot}
                data-state={at < index ? 'done' : at === index ? 'current' : 'next'}
              />
            ))}
          </div>
          <div className="ob-header-end">
            {showReportBug && (
              <Button
                id="feedback-launcher"
                variant="ghost"
                size="sm"
                className="ob-feedback"
                // Linkoo: report bug opens Linking support, not the n8n feedback dialog.
                onClick={() => window.open(supportUrl, '_blank', 'noopener,noreferrer')}
                aria-label={t('Report bug')}
              >
                <Bug size={16} aria-hidden="true" />
                <span className="ob-header-label">{t('Report bug')}</span>
              </Button>
            )}
          </div>
        </header>
      )}
      <main className="ob-main" ref={mainRef} tabIndex={-1} aria-label={stepName(step)}>
        {children}
      </main>
      {footer && <footer className="ob-frame-footer">{footer}</footer>}
    </div>
  );
}
