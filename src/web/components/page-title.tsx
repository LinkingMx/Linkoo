import { t } from '../../shared/i18n';
import { sidebarItems } from '../lib/navigation';

/* Linkoo: short serif taglines per page (decorative; the h1 name stays the label). */
const taglines: Partial<Record<string, string>> = {
  '/apps': 'Your tools',
  '/channels': 'Where we talk',
  '/tasks': 'On autopilot',
  '/usage': 'What it costs',
  '/vault': 'Kept private',
};

export function PageTitle({ path }: { path: (typeof sidebarItems)[number]['path'] }) {
  const item = sidebarItems.find((entry) => entry.path === path)!;
  const tagline = taglines[path];
  return (
    <div className="page-title-row">
      <div>
        <p className="linking-eyebrow" aria-hidden="true">
          <span>┤</span> {t(item.label)} <span>├</span>
        </p>
        {tagline && (
          <span className="linking-serif" aria-hidden="true">
            {t(tagline)}
          </span>
        )}
        <h1 className="page-title linking-display">{t(item.label)}</h1>
      </div>
    </div>
  );
}
