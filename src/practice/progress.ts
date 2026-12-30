import { addDays } from './days';

export type SectionState = 'new' | 'learning' | 'rusty' | 'solid';
export type Rating = 'clean' | 'nearly' | 'not-yet';

export interface Progress {
  state: SectionState;
  /** Percent of full tempo. Null until first rated, and always for a self-rated section. */
  speed: number | null;
  /** "Not yet" answers in a row. */
  misses: number;
  /** Different days rated Clean at full speed, or just Clean for a self-rated section. */
  cleanDays: string[];
  /** Position in REVIEW_GAPS of the review that is coming. */
  reviewStep: number;
  /** Set only while solid. */
  due: string | null;
  lastPracticed: string | null;
}

export const SLOWEST = 40;
export const FULL_SPEED = 100;
export const RUSTY_SPEED = 70;
const FIRST_SPEED = { new: 60, learning: 60, rusty: RUSTY_SPEED };
const CLEAN_DAYS_NEEDED = 2;
/** Days between reviews of a solid section. The last one repeats. */
const REVIEW_GAPS = [3, 7, 14, 30];

export function startProgress(state: 'new' | 'rusty'): Progress {
  return { state, speed: null, misses: 0, cleanDays: [], reviewStep: 0, due: null, lastPracticed: null };
}

export function workingSpeed(progress: Progress): number {
  // One set solid by hand still has the speed it was learned at, but only full speed passes a review.
  if (progress.state === 'solid') return FULL_SPEED;
  return progress.speed ?? FIRST_SPEED[progress.state];
}

export function isDue(progress: Progress, today: string): boolean {
  return progress.state === 'solid' && progress.due !== null && progress.due <= today;
}

const dueAfter = (step: number, today: string) => addDays(today, REVIEW_GAPS[step]!);

/** Never faster than it was being played. */
function becomeRusty(progress: Progress, played = workingSpeed(progress)): Progress {
  return { ...startProgress('rusty'), speed: Math.min(RUSTY_SPEED, played), lastPracticed: progress.lastPracticed };
}

function becomeSolid(progress: Progress, today: string): Progress {
  return { ...progress, state: 'solid', misses: 0, cleanDays: [], reviewStep: 0, due: dueAfter(0, today) };
}

/** `played.speed` is what was actually played; null for a self-rated section. */
export function rate(progress: Progress, rating: Rating, played: { speed: number | null; today: string }): Progress {
  const { speed, today } = played;
  const passed = rating === 'clean' && (speed === null || speed >= FULL_SPEED);

  if (progress.state === 'solid') {
    if (rating !== 'clean') {
      const rusty = becomeRusty(progress, speed ?? undefined);
      return { ...rusty, speed: speed && rusty.speed, lastPracticed: today };
    }
    if (!passed || !isDue(progress, today)) return { ...progress, lastPracticed: today };
    const reviewStep = Math.min(progress.reviewStep + 1, REVIEW_GAPS.length - 1);
    return { ...progress, reviewStep, due: dueAfter(reviewStep, today), lastPracticed: today };
  }

  const rated: Progress = {
    ...progress,
    state: progress.state === 'rusty' ? 'rusty' : 'learning',
    speed,
    misses: 0,
    lastPracticed: today,
  };
  if (rating === 'clean') {
    if (speed !== null) rated.speed = Math.min(FULL_SPEED, speed + 5);
    if (passed) rated.cleanDays = [...new Set([...progress.cleanDays, today])];
    return rated.cleanDays.length >= CLEAN_DAYS_NEEDED ? becomeSolid(rated, today) : rated;
  }
  if (rating === 'not-yet') {
    if (progress.misses === 0) return { ...rated, misses: 1 };
    if (speed !== null) rated.speed = Math.max(SLOWEST, speed - 10);
  }
  return rated;
}

export function setState(progress: Progress, state: SectionState, today: string): Progress {
  if (state === 'new') return startProgress('new');
  if (state === 'rusty') return becomeRusty(progress);
  if (state === 'solid') return becomeSolid(progress, today);
  return { ...progress, state, due: null, reviewStep: 0 };
}
