const KEY = 'reloaded-at';
const MINUTE = 60_000;

/** After a new version is published, a screen not yet loaded may be gone. Refreshing gets the new one, on the same page. */
export function refreshWhenOutdated() {
  window.addEventListener('vite:preloadError', (event) => {
    // Once is enough. If it fails again, the reason is something else.
    if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < MINUTE) return;
    sessionStorage.setItem(KEY, String(Date.now()));
    event.preventDefault();
    window.location.reload();
  });
}
