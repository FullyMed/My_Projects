// Every deploy renames the page files. A tab that was open before the deploy still asks for the
// old names, so opening another page fails. Reloading picks up the new version. It happens at most
// once a minute, so a file that's really missing can't cause a reload loop; ErrorBoundary shows a
// message instead. The time is kept in history.state, which survives a reload, so nothing is
// stored on the device that the Privacy Policy would have to list.
const KEY = "pxReloadedAt";
let reloading = false;

/** True while the page is about to reload, so ErrorBoundary doesn't flash its message. */
export const isReloading = () => reloading;

export function reloadOnStaleChunk() {
  window.addEventListener("vite:preloadError", () => {
    // Offline, a reload would swap the app for the browser's own error page.
    if (navigator.onLine === false) return;

    const state: unknown = window.history.state;
    const current = state && typeof state === "object" ? (state as Record<string, unknown>) : {};
    if (Date.now() - Number(current[KEY] ?? 0) < 60_000) return;

    window.history.replaceState({ ...current, [KEY]: Date.now() }, "");
    reloading = true;
    window.location.reload();
  });
}
