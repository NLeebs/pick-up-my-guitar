import type { ReactNode } from 'react';
import type { SectionState } from '../practice/progress';
import type { Song } from '../pack/schema';

/** A second tap this soon is an accident. */
export const DOUBLE_TAP_MS = 600;

export function Header(props: { title: string; note?: string; back?: string; children?: ReactNode }) {
  return (
    <header>
      {props.back && (
        <a className="button text" href={props.back}>
          <span aria-hidden="true">‹ </span>Back
        </a>
      )}
      <div>
        <h1>{props.title}</h1>
        {props.note && <small>{props.note}</small>}
      </div>
      {props.children}
    </header>
  );
}

const STATES: Record<SectionState, string> = { new: 'New', learning: 'Learning', rusty: 'Rusty', solid: 'Solid' };
export const STATE_NAMES = Object.entries(STATES) as [SectionState, string][];

export function StateTag({ state }: { state: SectionState }) {
  return <span className={`state ${state}`}>{STATES[state]}</span>;
}

export function capoText(capo: number) {
  return capo ? `Capo on fret ${capo}` : 'No capo';
}

export function ampText(amp: Song['amp']): string | null {
  if (!amp) return null;
  return [amp.slot && `Slot ${amp.slot}`, amp.preset, amp.settings].filter(Boolean).join(', ') || null;
}

/** "2027-01-06" as "Jan 6". */
export function dayText(day: string): string {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year!, month! - 1, date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
