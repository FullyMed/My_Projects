import { useEffect } from 'react';
import { openPublicPage } from '../utils/analytics';

const SITE_URL = 'https://journeyset.vercel.app';

/**
 * Sets document.title and the <meta name="description"> content for as long as
 * the calling component is mounted, restoring the previous values on unmount.
 * The app is a client-rendered SPA with no SSR, so this is the only way to get
 * per-route meta without adding a head-management dependency.
 *
 * Public pages also pass their path as `canonicalPath`, which adds a
 * <link rel="canonical"> so search engines don't list preview URLs. It also
 * marks the page as public, which is what Google Analytics is allowed to count.
 */
export function usePageMeta(title: string, description: string, canonicalPath?: string) {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = title;

    const meta = document.querySelector('meta[name="description"]');
    const previousDescription = meta?.getAttribute('content') ?? '';
    meta?.setAttribute('content', description);

    let canonical: HTMLLinkElement | null = null;
    let closePublicPage: (() => void) | undefined;
    if (canonicalPath) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      canonical.href = SITE_URL + canonicalPath;
      document.head.appendChild(canonical);
      closePublicPage = openPublicPage(canonicalPath, title);
    }

    return () => {
      closePublicPage?.();
      canonical?.remove();
      document.title = previousTitle;
      meta?.setAttribute('content', previousDescription);
    };
  }, [title, description, canonicalPath]);
}
