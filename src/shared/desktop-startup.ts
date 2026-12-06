import { t } from './i18n.ts';
export type StartupStage = 'computer' | 'storage' | 'workspace' | 'browser' | 'ready';

export function startupMessage(stage?: StartupStage) {
  if (stage === 'ready') return t('Getting ready…');
  if (stage === 'storage') return t('Preparing your database…');
  if (stage === 'workspace') return t('Preparing your workspace…');
  if (stage === 'browser') return t('Preparing your browser…');
  return t('Starting your private computer…');
}
