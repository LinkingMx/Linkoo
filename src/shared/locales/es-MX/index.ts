import { webComponents0 } from './web-components-0.ts';
import { webComponents1 } from './web-components-1.ts';
import { webComponents2 } from './web-components-2.ts';
import { webComponents3 } from './web-components-3.ts';
import { webPages0 } from './web-pages-0.ts';
import { webPages1 } from './web-pages-1.ts';
import { webShell } from './web-shell.ts';
import { pushWeb } from './push-web.ts';
import { server } from './server.ts';
import { approvals } from './approvals.ts';
import { shared } from './shared.ts';
import { push } from './push.ts';
import { ascCleanup } from './asc-cleanup.ts';
import { ascReport } from './asc-report.ts';
import { ascDelete } from './asc-delete.ts';
import { ascConsent } from './asc-consent.ts';
import { desktop } from './desktop.ts';

export const esMX: Record<string, string> = {
  ...webComponents0,
  ...webComponents1,
  ...webComponents2,
  ...webComponents3,
  ...webPages0,
  ...webPages1,
  ...webShell,
  ...pushWeb,
  ...server,
  ...shared,
  ...approvals,
  ...push,
  ...ascCleanup,
  ...ascReport,
  ...ascDelete,
  ...ascConsent,
  ...desktop,
};
