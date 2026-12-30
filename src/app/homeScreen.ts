import { daysBetween } from '../practice/days';

const DAYS_HIDDEN = 14;

/** iPads say they are Macs, but Macs have no touch screen. */
export function isAppleTouch({ platform, maxTouchPoints }: { platform: string; maxTouchPoints: number }): boolean {
  return /^(Mac|iPad|iPhone)/.test(platform) && maxTouchPoints > 1;
}

/**
 * Songs added in Safari can't be seen from the home screen, so the best time to suggest it is before the first one.
 * Someone trying the demo is only looking around, and isn't told.
 */
export function homeScreenTip(input: {
  appleTouch: boolean;
  standalone: boolean;
  ownSongs: number;
  hasDemo: boolean;
  hiddenOn: string | null;
  today: string;
}): 'before-songs' | 'with-songs' | null {
  const { appleTouch, standalone, ownSongs, hasDemo, hiddenOn, today } = input;
  if (!appleTouch || standalone) return null;
  if (hiddenOn && daysBetween(hiddenOn, today) < DAYS_HIDDEN) return null;
  if (ownSongs > 0) return 'with-songs';
  return hasDemo ? null : 'before-songs';
}
