import { z } from 'zod';
import { isDemo } from '../demo/demo';
import { daysBetween } from '../practice/days';
import type { Settings, SongRecord } from './practiceStore';

const BACKUP_VERSION = 1;
const DAYS_BETWEEN_BACKUPS = 14;

const day = z.iso.date();
const count = z.number().int().min(0);

const progressSchema = z.object({
  state: z.enum(['new', 'learning', 'rusty', 'solid']),
  speed: z.number().min(1).max(100).nullable(),
  misses: count,
  cleanDays: z.array(day),
  reviewStep: count.max(3),
  due: day.nullable(),
  lastPracticed: day.nullable(),
});

const recordSchema = z.object({
  songId: z.string().min(1),
  sections: z.record(z.string(), progressSchema),
  edits: z.object({
    amp: z
      .object({ slot: z.number().int().min(1).max(4).nullable(), preset: z.string().nullable(), settings: z.string().nullable() })
      .nullable()
      .optional(),
    notes: z.record(z.string(), z.string()),
  }),
  lastPlayed: day.nullable(),
});

const backupSchema = z.object({
  app: z.literal('pick-up-my-guitar'),
  backupVersion: z.literal(BACKUP_VERSION),
  madeOn: day,
  records: z.array(recordSchema),
  settings: z.object({
    focusSongId: z.string().nullable(),
    minutes: z.union([z.literal(10), z.literal(20), z.literal(30)]),
    clickVolume: z.number().min(1).max(40),
    countIn: z.boolean(),
    metronome: z.boolean(),
  }),
});

const versionSchema = z.object({ app: z.literal('pick-up-my-guitar'), backupVersion: z.number() });

export type BackupResult =
  | { ok: true; madeOn: string; records: SongRecord[]; settings: Partial<Settings> }
  | { ok: false; message: string };

/** Leaves out the demo, whose history isn't anyone's. */
export function writeBackup(records: SongRecord[], settings: Settings, today: string): { fileName: string; text: string } {
  const { focusSongId, minutes, clickVolume, countIn, metronome } = settings;
  const backup: z.infer<typeof backupSchema> = {
    app: 'pick-up-my-guitar',
    backupVersion: BACKUP_VERSION,
    madeOn: today,
    records: records.filter((record) => !isDemo(record.songId)),
    settings: { focusSongId: focusSongId && isDemo(focusSongId) ? null : focusSongId, minutes, clickVolume, countIn, metronome },
  };
  return { fileName: `guitar-practice-${today}.json`, text: JSON.stringify(backup, null, 2) };
}

/** Never throws: anything that can't be read comes back as a message to show. */
export function readBackup(text: string): BackupResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    data = null;
  }
  // Checked first, so a newer file is never reported as damaged.
  const version = versionSchema.safeParse(data);
  if (version.success && version.data.backupVersion > BACKUP_VERSION) {
    return { ok: false, message: 'This backup was made with a newer version of the app. Refresh the app and try again.' };
  }
  const result = backupSchema.safeParse(data);
  if (!result.success) {
    return { ok: false, message: "This file isn't a practice backup, or it's damaged. Nothing was changed." };
  }
  const { madeOn, records, settings } = result.data;
  return { ok: true, madeOn, records, settings };
}

export function backupIsDue({ firstUsed, lastBackup }: Settings, today: string): boolean {
  const since = lastBackup ?? firstUsed;
  return since !== null && daysBetween(since, today) >= DAYS_BETWEEN_BACKUPS;
}
