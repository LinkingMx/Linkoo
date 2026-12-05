import posthogHost from './posthog-host.json' with { type: 'json' };

export const posthogConfig = {
  key: posthogHost.key,
  host: posthogHost.host,
  schemaVersion: posthogHost.schemaVersion,
} as const;

export interface AnalyticsDestination {
  key: string;
  host: string;
}

export function analyticsDestination(
  env: Record<string, string | undefined>,
): AnalyticsDestination | null {
  const key = env.NOD_POSTHOG_KEY?.trim();
  const host = env.NOD_POSTHOG_HOST?.trim().replace(/\/+$/, '');
  if (!key || !host) return null;
  try {
    const protocol = new URL(host).protocol;
    if (protocol !== 'https:' && protocol !== 'http:') return null;
  } catch {
    return null;
  }
  return { key, host };
}

export interface AnalyticsConfiguration {
  enabled: boolean;
  destination?: AnalyticsDestination;
  distinctId: string | null;
  environment: 'development' | 'production';
  appVersion?: string;
  surveys?: boolean;
  seenSurveys?: string[];
}
