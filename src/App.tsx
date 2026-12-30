import { lazy, Suspense } from 'react';
import { PracticeApp } from './app/PracticeApp';
import { useRoute } from './app/route';

const Maker = lazy(() => import('./maker/Maker'));

export function App() {
  const route = useRoute();
  if (route.page === 'maker') {
    return (
      <Suspense fallback={<p>Loading…</p>}>
        <Maker />
      </Suspense>
    );
  }
  return <PracticeApp route={route} />;
}
