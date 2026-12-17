/*
 * Every deploy renames the page files. A tab that was open before the deploy
 * still asks for the old names, so opening another page fails. Reloading picks
 * up the new version. It happens at most once a minute, so a file that's really
 * missing can't cause a reload loop (ErrorBoundary shows a message instead).
 */
const RELOADED_AT_KEY = 'journeyset:v1:reloaded_at';
let reloading = false;

/** True while the page is about to reload, so ErrorBoundary doesn't flash its message. */
export const isReloading = () => reloading;

export const reloadOnStaleChunk = () => {
  window.addEventListener('vite:preloadError', () => {
    // Offline, a reload would swap the app for the browser's own error page.
    if (navigator.onLine === false) return;
    try {
      const last = Number(sessionStorage.getItem(RELOADED_AT_KEY) ?? 0);
      if (Date.now() - last < 60_000) return;
      sessionStorage.setItem(RELOADED_AT_KEY, String(Date.now()));
    } catch {
      return; // No storage means no way to stop a loop.
    }
    reloading = true;
    window.location.reload();
  });
};
