import { lazy, Suspense, useSyncExternalStore } from 'react';

const IpadTest = lazy(() => import('./spike/IpadTest'));

function subscribeToHash(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

export function App() {
  const hash = useSyncExternalStore(subscribeToHash, () => window.location.hash);
  if (hash === '#/ipad-test') {
    return (
      <Suspense fallback={<p>Loading…</p>}>
        <IpadTest />
      </Suspense>
    );
  }
  return <h1>Pick Up My Guitar</h1>;
}
