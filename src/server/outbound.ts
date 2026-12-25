type Environment = Record<string, string | undefined>;

export interface OutboundDestination {
  name: string;
  hosts: string[];
  open: boolean;
  control: string;
}

export function outboundEnabled(
  env: Environment,
  name: 'NOD_COMPOSIO_ENABLED' | 'NOD_EXA_ENABLED',
) {
  const value = env[name]?.trim() || 'true';
  if (value !== 'true' && value !== 'false')
    throw new Error(`${name} must be true or false. Leave it empty to keep the connection on.`);
  return value === 'true';
}

export function voiceLiveEnabled(env: Environment) {
  return ['1', 'true'].includes((env.NOD_VOICE_LIVE ?? '').trim().toLowerCase());
}

export function outboundHost(address: string | undefined) {
  if (!address?.trim()) return [];
  try {
    return [new URL(address).host];
  } catch {
    return [];
  }
}

export function outboundSummary(destinations: OutboundDestination[]) {
  const list = (open: boolean) =>
    destinations
      .filter((destination) => destination.open === open)
      .map(
        ({ name, hosts, control }) =>
          `${name} [${hosts.join(', ') || 'no destination'}] (${control})`,
      )
      .join('; ') || 'none';
  return `Linkoo outbound destinations. Open: ${list(true)}. Closed: ${list(false)}.`;
}
