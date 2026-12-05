import { useEffect } from 'react';
import { sidebarItems } from './navigation';

// Linkoo: per-page tab title, "<Page> · Linkoo"; chat and unknown pages are just "Linkoo".
export function documentTitleFor(path: string) {
  // The privacy page sets its own title.
  if (/^\/privacy\/?$/.test(path)) return null;
  const item = sidebarItems.find(
    (entry) => entry.path !== '/' && (path === entry.path || path.startsWith(`${entry.path}/`)),
  );
  return item ? `${item.label} · Linkoo` : 'Linkoo';
}

export function useDocumentTitle(path: string) {
  useEffect(() => {
    const title = documentTitleFor(path);
    if (title) document.title = title;
  }, [path]);
}
