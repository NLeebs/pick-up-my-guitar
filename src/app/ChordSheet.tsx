import { memo } from 'react';
import { readChordPro } from '../song/chordPro';

/** Words with chords above them. Lines are numbered as readChordPro gives them. */
export const ChordSheet = memo(function ChordSheet(props: {
  text: string;
  activeLine?: number | null;
  activePiece?: number | null;
  onLine?(line: number): void;
}) {
  const { text, activeLine = null, activePiece = null, onLine } = props;
  return (
    <div className="sheet-lines">
      {readChordPro(text).map((line, i) => {
        if (line.kind === 'blank') return <div key={i} className="blank" />;
        if (line.kind === 'comment') {
          return (
            <p key={i} className="soft">
              {line.text}
            </p>
          );
        }
        const active = i === activeLine;
        const words = line.pieces.map((piece, n) => (
          <span key={n}>
            <b className={active && n === activePiece ? 'now' : undefined}>{piece.chord}</b>
            {piece.text || ' '}
          </span>
        ));
        const className = active ? 'line on' : 'line';
        return onLine ? (
          <button key={i} type="button" className={className} onClick={() => onLine(i)}>
            {words}
          </button>
        ) : (
          <div key={i} className={className}>
            {words}
          </div>
        );
      })}
    </div>
  );
});
