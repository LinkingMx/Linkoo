import type { VaultActivityEntry, VaultActivityReason } from './contracts';
import { t } from './i18n.ts';

export const vaultReasons: Record<VaultActivityReason, string> = {
  owner: 'You requested it',
  asked: 'You asked',
  schedule: 'Schedule',
  always: 'Always for this site',
  allowed: 'You allowed it',
  revoked: 'You removed access',
  entered: 'You entered it',
  picked: 'You chose it',
  mailbox: 'From your email',
  readonly: 'Read-only work',
  background: 'Background work',
  injection: 'A page had instructions',
  unrequested: 'You didn’t mention it',
  rule: 'Your rule',
  payment: 'You approved',
  code_typed: 'You approved',
  said_yes: 'You approved',
};

function formatMoney(amount: { minor: number; currency: string }, locale?: string) {
  const format = new Intl.NumberFormat(locale, { style: 'currency', currency: amount.currency });
  return format.format(amount.minor / 10 ** (format.resolvedOptions().maximumFractionDigits ?? 2));
}

function site(origin: string) {
  try {
    return new URL(origin).host.replace(/^www\./, '');
  } catch {
    return t('Website');
  }
}

export function vaultActivityTitle(entry: VaultActivityEntry, locale?: string) {
  const where = site(entry.origin);
  const amount = entry.amount ? `${formatMoney(entry.amount, locale)} ` : '';
  const card = entry.itemKind === 'card';
  switch (entry.action) {
    case 'card':
      return t('Submitted card for {amount}at {where}', { amount, where });
    case 'uncertain':
      return t('Result unknown at {where}', { where });
    case 'permission':
      return card ? t('Changed payment permission') : t('Changed access to {where}', { where });
    case 'reveal':
      return card
        ? t('Revealed a saved card value')
        : t('Revealed a saved value for {where}', { where });
    case 'session':
      return t('Opened a saved session on {where}', { where });
    case 'code':
      return t('Entered a code on {where}', { where });
    case 'held':
      return card
        ? t('Didn’t pay at {where}', { where })
        : t('Didn’t sign in to {where}', { where });
    case 'asked':
      return card
        ? t('Asked to pay {amount}at {where}', { amount, where })
        : t('Asked to sign in to {where}', { where });
    default:
      return t('Submitted a login to {where}', { where });
  }
}
