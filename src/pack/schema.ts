import { z } from 'zod';

export const SCHEMA_VERSION = 1;

const text = z.string().refine((value) => value.trim() !== '', 'must not be blank');
const count = z.number().int().min(0);
const time = z.number().min(0);

const sectionSchema = z.object({
  id: text,
  name: text,
  kind: z.enum(['chords', 'riff', 'solo']),
  difficulty: z.number().int().min(1).max(5),
  notes: z.string().nullable(),
  lesson: z
    .object({ videoId: text, startSec: time, endSec: time.nullable() })
    .refine((l) => l.endSec === null || l.endSec > l.startSec, 'must end after it starts')
    .nullable(),
  /** Index in playOrder of the occurrence to practice. Null means the first. */
  practiceOccurrence: count.nullable(),
});

const occurrenceSchema = z.object({
  sectionId: text,
  /** Zero-based, and the end bar is included. */
  bars: z
    .object({ start: count, end: count })
    .refine((b) => b.end >= b.start, 'must not end before it starts')
    .nullable(),
  recording: z
    .object({ startMs: time, endMs: time })
    .refine((r) => r.endMs > r.startMs, 'must end after it starts')
    .nullable(),
  chordPro: z.string().nullable(),
  lengthBars: z.number().positive().nullable(),
});

/** alphaTab's own field names, including its spelling of "barOccurence". */
const syncPointSchema = z.object({
  barIndex: count,
  barPosition: z.number().min(0).max(1),
  barOccurence: count,
  millisecondOffset: time,
});

const songSchema = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    id: z.uuid(),
    title: text,
    artist: z.string().nullable(),
    key: z.string().nullable(),
    tempo: z.number().min(20).max(400).nullable(),
    capo: count.max(12),
    tuning: z.object({
      name: text,
      /** Low to high, like "E2" or "Eb2". */
      strings: z.array(z.string().regex(/^[A-G][#b]?\d$/, 'must be a note like E2 or Eb2')).length(6),
    }),
    amp: z
      .object({
        slot: z.number().int().min(1).max(4).nullable(),
        preset: z.string().nullable(),
        settings: z.string().nullable(),
      })
      .nullable(),
    chordShapes: z.array(
      z.object({ name: text, frets: z.array(count.nullable()).length(6), baseFret: z.number().int().min(1) }),
    ),
    sections: z.array(sectionSchema),
    playOrder: z.array(occurrenceSchema),
    learningOrder: z.array(z.string()),
    syncPoints: z.array(syncPointSchema),
    files: z.object({
      tab: z.string().regex(/^tab(\.[a-z0-9]+)?$/, 'must be a name like tab.gp5').nullable(),
      trackIndex: count,
      recording: z.string().regex(/^recording(\.[a-z0-9]+)?$/, 'must be a name like recording.mp3').nullable(),
    }),
  })
  .superRefine((song, ctx) => {
    const bad = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path, message });
    const ids = new Set(song.sections.map((s) => s.id));

    if (ids.size !== song.sections.length) bad(['sections'], 'two sections have the same id');
    if (song.learningOrder.length !== ids.size || !song.learningOrder.every((id) => ids.delete(id))) {
      bad(['learningOrder'], 'must list every section once');
    }

    song.playOrder.forEach((o, i) => {
      if (!song.sections.some((s) => s.id === o.sectionId)) {
        bad(['playOrder', i, 'sectionId'], 'names a section that does not exist');
      }
      if (o.bars && !song.files.tab) bad(['playOrder', i, 'bars'], 'needs a tab file');
      if (o.recording && !song.files.recording) bad(['playOrder', i, 'recording'], 'needs a recording file');
    });

    song.sections.forEach((s, i) => {
      if (s.practiceOccurrence !== null && song.playOrder[s.practiceOccurrence]?.sectionId !== s.id) {
        bad(['sections', i, 'practiceOccurrence'], 'points at a different section');
      }
    });

    if (song.syncPoints.length > 0 && !(song.files.tab && song.files.recording)) {
      bad(['syncPoints'], 'needs both a tab and a recording');
    }

    const hasContent =
      song.sections.some((s) => s.lesson) || song.playOrder.some((o) => o.chordPro?.trim() || o.bars || o.recording);
    if (!hasContent) bad(['sections'], 'at least one needs chords, a tab, a recording or a lesson');
  });

export type Song = z.infer<typeof songSchema>;
export type Section = z.infer<typeof sectionSchema>;
export type Occurrence = z.infer<typeof occurrenceSchema>;
export type SyncPoint = z.infer<typeof syncPointSchema>;

export type SongResult =
  | { ok: true; song: Song }
  | { ok: false; reason: 'newer-version' | 'invalid'; detail: string };

const versionSchema = z.object({ schemaVersion: z.number() });

export function parseSong(input: unknown): SongResult {
  // Checked first, so a newer file is never reported as damaged.
  const version = versionSchema.safeParse(input);
  if (version.success && version.data.schemaVersion > SCHEMA_VERSION) {
    return { ok: false, reason: 'newer-version', detail: `version ${version.data.schemaVersion}` };
  }

  const result = songSchema.safeParse(input);
  if (result.success) return { ok: true, song: result.data };

  const issue = result.error.issues[0]!;
  const field = issue.path.map((part) => (typeof part === 'number' ? part + 1 : String(part))).join(' ');
  return { ok: false, reason: 'invalid', detail: `${field || 'song'}: ${issue.message}` };
}
