import { FULL_SPEED, SLOWEST } from '../practice/progress';

const STEP = 5;

export function SpeedControl({ speed, onChange }: { speed: number; onChange(speed: number): void }) {
  return (
    <span className="speed" role="group" aria-label="Speed">
      <button type="button" aria-label="Slower" disabled={speed <= SLOWEST} onClick={() => onChange(Math.max(SLOWEST, speed - STEP))}>
        −
      </button>
      <output>{speed}%</output>
      <button type="button" aria-label="Faster" disabled={speed >= FULL_SPEED} onClick={() => onChange(Math.min(FULL_SPEED, speed + STEP))}>
        +
      </button>
    </span>
  );
}
