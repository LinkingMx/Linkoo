import { useEffect } from 'react';
import { sidebarItems } from './navigation';

// Linkoo: per-page tab title, "<Page> · Linkoo"; chat and unknown pages are just "Linkoo".
export function documentTitleFor(path: string) {
  if (/^\/privacy\/?$/.test(path)) return null; // the privacy page sets its own title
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
