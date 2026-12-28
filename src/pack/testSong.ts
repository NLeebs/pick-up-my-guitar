import type { Song } from './schema';

/** The smallest valid song. Made up, for tests only. */
export function testSong(overrides: Partial<Song> = {}): Song {
  return {
    schemaVersion: 1,
    id: '11111111-1111-4111-8111-111111111111',
    title: 'La La',
    artist: null,
    key: null,
    tempo: null,
    capo: 0,
    tuning: { name: 'Standard', strings: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'] },
    amp: null,
    chordShapes: [],
    sections: [
      { id: 'verse', name: 'Verse', kind: 'chords', difficulty: 1, notes: null, lesson: null, practiceOccurrence: null },
    ],
    playOrder: [{ sectionId: 'verse', bars: null, recording: null, chordPro: '[C]la [F]la [G]la', lengthBars: null }],
    learningOrder: ['verse'],
    syncPoints: [],
    files: { tab: null, trackIndex: 0, recording: null },
    ...overrides,
  };
}
