import { useSyncExternalStore } from 'react';

export type Route =
  | { page: 'today' | 'library' | 'backup' | 'session' | 'find-song' | 'play-song' | 'maker' | 'missing' }
  | { page: 'song' | 'find' | 'play'; songId: string }
  | { page: 'practice' | 'look-up'; songId: string; sectionId: string };

/** The parts after "#/". Each may hold any characters. */
export const href = (...parts: string[]) => `#/${parts.map(encodeURIComponent).join('/')}`;

export function readRoute(hash: string): Route {
  let parts: string[];
  try {
    parts = hash.replace(/^#?\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  } catch {
    return { page: 'missing' };
  }
  const [first, songId, third, fourth] = parts;
  const count = parts.length;
  if (count === 0) return { page: 'today' };
  if (count === 1) {
    if (first === 'library' || first === 'backup' || first === 'session' || first === 'maker') return { page: first };
    if (first === 'find') return { page: 'find-song' };
    if (first === 'play') return { page: 'play-song' };
  }
  if (count === 2 && (first === 'song' || first === 'find' || first === 'play')) return { page: first, songId: songId! };
  if (count === 3 && first === 'find') return { page: 'look-up', songId: songId!, sectionId: third! };
  if (count === 4 && first === 'song' && third === 'practice') return { page: 'practice', songId: songId!, sectionId: fourth! };
  return { page: 'missing' };
}

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

export function useRoute(): Route {
  return readRoute(useSyncExternalStore(subscribe, () => window.location.hash));
}

export function go(...parts: string[]) {
  window.location.hash = href(...parts);
}

/** Goes somewhere without leaving this page in the Back history. */
export function goInstead(...parts: string[]) {
  window.location.replace(href(...parts));
}
