import type { Song } from '../pack/schema';
import { shapeFor, type Shape } from '../song/chordShapes';

const FEWEST_ROWS = 5;
/** As many frets as a guitar has. */
const MOST_ROWS = 24;
const LEFT = 26;
const TOP = 24;
const ACROSS = 15;
const DOWN = 18;

export function ShapeDrawing({ name, shape }: { name: string; shape: Shape }) {
  const { frets, baseFret } = shape;
  const rows = Math.min(MOST_ROWS, Math.max(FEWEST_ROWS, ...frets.map((f) => (f ?? 0) - baseFret + 1)));
  const height = TOP + rows * DOWN + 8;
  const label = `${name}: ${frets.map((f) => f ?? 'x').join(' ')}`;
  return (
    <svg viewBox={`0 0 112 ${height}`} width="112" height={height} role="img" aria-label={label} fill="currentColor" fontSize="13">
      {frets.map((_, i) => (
        <path key={i} d={`M${LEFT + i * ACROSS} ${TOP}v${rows * DOWN}`} stroke="currentColor" />
      ))}
      {Array.from({ length: rows + 1 }, (_, i) => (
        <path key={i} d={`M${LEFT} ${TOP + i * DOWN}h${5 * ACROSS}`} stroke="currentColor" strokeWidth={i === 0 && baseFret === 1 ? 4 : 1} />
      ))}
      {baseFret > 1 && (
        <text x={LEFT - 10} y={TOP + DOWN * 0.7} textAnchor="end">
          {baseFret}
        </text>
      )}
      {frets.map((fret, i) => {
        const x = LEFT + i * ACROSS;
        if (!fret) {
          return (
            <text key={i} x={x} y={TOP - 7} textAnchor="middle">
              {fret === 0 ? '○' : '×'}
            </text>
          );
        }
        const row = fret - baseFret;
        return row < 0 || row >= rows ? null : <circle key={i} cx={x} cy={TOP + (row + 0.5) * DOWN} r={6} fill="#201335" />;
      })}
    </svg>
  );
}

export function ChordDiagrams({ names, song }: { names: string[]; song: Pick<Song, 'tuning' | 'chordShapes'> }) {
  const chords = names.map((name) => ({ name, shape: shapeFor(name, song) }));
  const without = chords.filter((c) => !c.shape).map((c) => c.name);
  return (
    <>
      <div className="chords">
        {chords.map(
          ({ name, shape }) =>
            shape && (
              <figure key={name}>
                <figcaption>{name}</figcaption>
                <ShapeDrawing name={name} shape={shape} />
              </figure>
            ),
        )}
      </div>
      {without.length > 0 && (
        <p className="soft">
          No fingering for {without.join(', ')} in this tuning. Add {without.length === 1 ? 'one' : 'them'} in the pack maker.
        </p>
      )}
    </>
  );
}
