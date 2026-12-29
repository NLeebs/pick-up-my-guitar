import { lazy, Suspense, useSyncExternalStore } from 'react';

const Maker = lazy(() => import('./maker/Maker'));
const IpadTest = lazy(() => import('./spike/IpadTest'));

function subscribeToHash(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

export function App() {
  const hash = useSyncExternalStore(subscribeToHash, () => window.location.hash);
  if (hash === '#/maker') {
    return (
      <Suspense fallback={<p>Loading…</p>}>
        <Maker />
      </Suspense>
    );
  }
  if (hash === '#/ipad-test') {
    return (
      <Suspense fallback={<p>Loading…</p>}>
        <IpadTest />
      </Suspense>
    );
  }
  return (
    <main>
      <h1>Pick Up My Guitar</h1>
      <p>
        <a href="#/maker">Make a song pack</a>
      </p>
      {/* The home screen icon always opens this page, so the test page needs a link while it exists. */}
      <a href="#/ipad-test">iPad test</a>
    </main>
  );
}
