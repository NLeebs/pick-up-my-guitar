import { useEffect } from 'react';

/** Keeps the screen on while this is shown. */
export function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let done = false;
    const request = async () => {
      if (document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return;
      try {
        const got = await navigator.wakeLock.request('screen');
        if (done) void got.release();
        else lock = got;
      } catch {
        // Refused, on low power for example. Practice works without it.
      }
    };
    void request();
    // The device takes it back whenever the app is hidden.
    document.addEventListener('visibilitychange', request);
    return () => {
      done = true;
      document.removeEventListener('visibilitychange', request);
      void lock?.release();
    };
  }, []);
}
