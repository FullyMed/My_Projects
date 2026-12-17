import { useLocation } from "wouter";

const lengthAtLoad = window.history.length;

// Navigation API: canGoBack only counts this site's own pages. Not in TypeScript 5.6's types yet.
type WithNavigation = { navigation?: { canGoBack?: boolean } };

/** Goes back inside the app, or to Home when the page was opened directly from a link or bookmark. */
export function useGoBack() {
  const [, setLocation] = useLocation();

  return () => {
    const canGoBack =
      (window as WithNavigation).navigation?.canGoBack ?? window.history.length > lengthAtLoad;
    if (canGoBack) window.history.back();
    else setLocation("/");
  };
}
