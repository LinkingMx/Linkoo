import { useEffect, type CSSProperties } from 'react';
import { DataSharing } from '../../../components/data-sharing';
import { LockKeyhole, MousePointerClick, ShieldCheck, Sparkles } from '../../../components/icons';
import { NodGlyph } from '../../../components/motion';
import { Button } from '../../../components/ui';
import { appPages } from '../../../../shared/app-links';
import { desktopRuntimeAvailable } from '../../../lib/desktop';
import { brandCredit, legalLinks } from '../../../../shared/brand.ts';
import type { StepProps } from '..';

function differentiators(local: boolean) {
  return [
    {
      icon: MousePointerClick,
      title: 'Gets tasks done',
      text: 'Uses your apps and a browser to finish tasks.',
    },
    {
      icon: Sparkles,
      title: 'Works proactively',
      text: `Turn on automatic prep in ${appPages['/settings/notifications']}.`,
    },
    {
      icon: LockKeyhole,
      title: `Runs on your ${local ? 'computer' : 'server'}`,
      text: 'Private workspace. Your AI provider, your key.',
    },
    {
      icon: ShieldCheck,
      title: 'Keeps you in control',
      text: 'Asks before any risky action.',
    },
  ];
}

export function Welcome({
  onNext,
  usageShared,
  traces,
  actionLabel = 'Get started',
  local = desktopRuntimeAvailable() ||
    ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname),
  note = true,
}: Omit<StepProps, 'ownerId'> & { actionLabel?: string; local?: boolean; note?: boolean }) {
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      const surface =
        event.target === document.body || event.target === document.querySelector('.ob-main');
      if (event.key !== 'Enter' || !surface || event.repeat) return;
      onNext();
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, [onNext]);

  return (
    <section className="ob-step ob-welcome">
      <div className="ob-welcome-content">
        <h1 className="ob-welcome-wordmark" aria-label="Linkoo">
          <NodGlyph size={48} mode="bounce" className="ob-welcome-mark" />
          <span aria-hidden="true">Linkoo</span>
        </h1>
        <p className="ob-welcome-copy">Less busywork. More done.</p>
        <ul className="ob-welcome-points">
          {differentiators(local).map(({ icon: Icon, title, text }, index) => (
            <li
              key={title}
              className="ob-welcome-point"
              style={{ '--point-delay': `${200 + index * 90}ms` } as CSSProperties}
            >
              <span className="ob-welcome-point-icon" aria-hidden="true">
                <Icon size={18} />
              </span>
              <span>
                <strong>{title}</strong>
                <span>{text}</span>
              </span>
            </li>
          ))}
        </ul>
        {usageShared && (
          <p className="ob-welcome-usage">
            Please keep usage data on so I can improve where I get stuck.
            <br />
            <DataSharing className="ob-link" usage traces={traces?.enabled} />
          </p>
        )}
        <Button onClick={onNext}>{actionLabel}</Button>
      </div>
      {note && <WelcomeNote />}
    </section>
  );
}

export function WelcomeNote() {
  // Linkoo: credit Nod; show legal links only once Linking publishes its own.
  return (
    <p className="ob-welcome-note">
      Linkoo {brandCredit}, the open-source agent from n8n.
      {legalLinks && (
        <>
          <br />
          <a className="ob-link" href={legalLinks.terms} target="_blank" rel="noreferrer">
            Terms of Use
          </a>
          {' · '}
          <a className="ob-link" href={legalLinks.privacy} target="_blank" rel="noreferrer">
            Privacy policy
          </a>
        </>
      )}
    </p>
  );
}
