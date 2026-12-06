import { Component, type ReactNode } from 'react';
import { useSession } from '../hooks/use-session';
import { desktopRendererReady } from '../lib/desktop';
import { captureAnalytics } from '../lib/analytics';
import { recordFeedbackError } from '../lib/feedback-errors';
import { supportUrl } from '../../shared/brand';
import { t } from '../../shared/i18n';

class AppBoundary extends Component<
  { children: ReactNode; ownerId: string | null },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error) {
    recordFeedbackError('render', error);
    desktopRendererReady();
    captureAnalytics('ui_error', { area: 'application', action: 'render' });
  }
  render() {
    if (this.state.failed)
      return (
        <main className="empty-state">
          <h1>{t('Let’s try that again.')}</h1>
          <p>{t('The workspace could not be displayed.')}</p>
          <button
            className="button button-primary button-default"
            onClick={() => window.location.reload()}
          >
            {t('Reload Linkoo')}
          </button>
          {/* Linkoo: Report bug opens Linking support instead of the n8n feedback intake. */}
          <a
            className="button button-outline button-default"
            href={supportUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t('Report bug')}
          </a>
        </main>
      );
    return this.props.children;
  }
}

export function AppRoot({
  children,
}: {
  children(sessionState: ReturnType<typeof useSession>): ReactNode;
}) {
  const sessionState = useSession();
  const ownerId =
    !sessionState.loading && !sessionState.locked && sessionState.session?.settings
      ? (sessionState.session.user?.id ?? null)
      : null;
  return (
    <AppBoundary key={`${ownerId ?? ''}:${sessionState.epoch}`} ownerId={ownerId}>
      {children(sessionState)}
    </AppBoundary>
  );
}
