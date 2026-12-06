import { createPrivateKey, sign, type KeyObject } from 'node:crypto';

const lifetimeMs = 50 * 60_000;

function encode(value: object) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

export function signProviderToken(key: KeyObject, keyId: string, teamId: string, issuedAt: number) {
  const input = `${encode({ alg: 'ES256', kid: keyId })}.${encode({
    iss: teamId,
    iat: Math.floor(issuedAt / 1000),
  })}`;
  const signature = sign('sha256', Buffer.from(input), { key, dsaEncoding: 'ieee-p1363' });
  return `${input}.${signature.toString('base64url')}`;
}

export function parsePrivateKey(pem: string) {
  try {
    const key = createPrivateKey(pem.replaceAll('\\n', '\n'));
    return key.asymmetricKeyType === 'ec' ? key : undefined;
  } catch {
    return undefined;
  }
}

export function createProviderTokens(
  key: KeyObject,
  keyId: string,
  teamId: string,
  now: () => number = Date.now,
) {
  let cached: { value: string; issuedAt: number } | undefined;
  return {
    current(refresh = false) {
      if (refresh || !cached || now() - cached.issuedAt >= lifetimeMs)
        cached = { value: signProviderToken(key, keyId, teamId, now()), issuedAt: now() };
      return cached.value;
    },
  };
}
