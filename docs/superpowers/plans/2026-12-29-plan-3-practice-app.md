# Plan 3: Practice App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The owner opens the iPad, taps **Start**, and is playing the right section within about 30 seconds; any forgotten part, and a whole-song play-along, are a few taps away.

**Architecture:** The practice rules, queue, song reading and backup are plain TypeScript modules with no React or browser calls. Four small players (tab, recording, chords, lesson) share one interface, so the practice screen doesn't care which is playing. React screens in `src/app/` show these and save every change to IndexedDB as it happens.

**Tech Stack:** As Plans 1 and 2. One new development-only dependency: `@playwright/test` 1.66.1, for the browser tests the spec asks for.

**Spec:** `docs/superpowers/specs/2026-12-28-song-packs-and-practice-design.md`, mainly "Practice app", "Playing real recordings", "Data and safety" and "Testing".

## Where this fits

Plan 3 of 4. The iPad test (`docs/ipad-test.md`) and pack maker test (`docs/pack-maker-test.md`) both passed. This plan replaces the test page, and adds the custom chord shapes left over from Plan 2. Plan 4 is the public demo and the first week of real use.

## Decisions for the owner to check

The spec leaves these open. Each is this plan's choice.

1. **A 10-minute session has two items:** the focus song's next section, then a play-through when one is available. The warm-up only fits when there is no play-through. 20 minutes has four items; 30 has six.
2. **"Mostly solid"** means at least three quarters of a song's sections are solid.
3. **A rusty section stays rusty until it is solid again**, so it keeps coming back as a warm-up.
4. **After four loops the three rating buttons light up, but the music keeps going.** They can be tapped at any time, and **Undo** takes back the last tap.
5. **Chords-only songs are assumed to have four beats in a bar**, because packs don't say. It is labeled as an estimate.
6. **Removing a song keeps its practice history**, so adding it again picks up where it was.

## Global Constraints

- Node 24, and the exact versions already pinned. The only new dependency is `@playwright/test` 1.66.1.
- "The public repo and site contain code and demo content only." Unit and browser tests build small made-up songs in code.
- "No file is ever uploaded to a server." No analytics. The only request to another site is YouTube's player, and only after a lesson is opened.
- Everything except lessons works offline.
- Designed "for an iPad in landscape and usable in portrait": 1180 × 820 and 820 × 1180. Touch targets are at least 48 px; play, speed and rating controls at least 64 px. Nothing depends on hover.
- alphaTab's logo stays visible.
- Dates are the iPad's local calendar days, written `YYYY-MM-DD`. Rules take `today` as an argument and never read the clock.
- Existing songs on the owner's iPad must survive the storage upgrade.
- Mockups go to the owner before screens are built (Task 1).
- Work on branch `plan-3-practice-app`. Commit as `77290887+NLeebs@users.noreply.github.com`. Push over HTTPS; don't use `gh` or SSH. Merge to `main` only with the owner's OK.

## Review Focus

1. Songs added with the test page have no practice history: the app asks **Have you played this before?** before using them, and never crashes or guesses. (Tasks 4, 9)
2. A new version is published while the app is open: a screen that can no longer load refreshes the app once and returns to the same place. (Task 9)
3. The iPad locks, a call comes in or headphones are unplugged mid-loop: the button shows **Play**, and one tap carries on. (Tasks 8, 10)
4. A pack is replaced or removed while its section is in today's session: that item goes away and the rest carries on. (Tasks 3, 11)
5. A session is left open overnight: the next day starts a new one, and ratings count for the day they were given. (Tasks 2, 3, 11)

## File Structure

| File | Responsibility |
|---|---|
| `src/practice/progress.ts` | Speed, state and review dates for one section |
| `src/practice/queue.ts` | What to practice today |
| `src/practice/days.ts` | Local calendar days |
| `src/song/heard.ts` | Finds each part among the bars heard (moved from `src/maker/packDraft.ts`) |
| `src/song/material.ts` | What a section can show and loop |
| `src/song/timeline.ts` | When each part, line and chord is played |
| `src/song/chordPro.ts` | ChordPro text to lines |
| `src/song/chordShapes.ts` | Fingerings for chord names |
| `src/storage/database.ts` | The iPad database and its upgrade |
| `src/storage/practiceStore.ts` | History, iPad edits and settings |
| `src/storage/backup.ts` | Backup file, out and in |
| `src/players/*.ts` | The four players, clicks and reference tones |
| `src/app/*.tsx`, `src/app/app.css` | One file per screen |
| `e2e/*.spec.ts` | Browser tests |

---

### Task 1: Mockup for the owner

**Files:** none in the repo.

- [x] **Step 1:** Make a clickable HTML mockup with made-up content, at 1180 × 820 and 820 × 1180: Today (with a session, and empty), the tuning check, section practice (tab, and chords), I forgot a part, play-along, library, song page, and backup.
- [x] **Step 2:** Send it to the owner. Tasks 2 to 8 don't depend on it and continue meanwhile. **Do not start Task 9 without approval.** Record requested changes under this task.

Approved 2026-12-29, with new colors, for the pack maker too. Exact shades: midnight violet `#201335` for actions, and for the border and text of secondary buttons; ivory `#fffded` for the background and every surface; dusty grape `#4f4789` for the cursor and for switches that are on; yellow `#fce762` and orange `#ffb17a` as accents. Text stays near-black. Today's song card sits on a light shade of the grape, `#dcdae7`.

### Task 2: Practice rules

**Files:**
- Create: `src/practice/days.ts`, `src/practice/progress.ts`, and a `.test.ts` beside each

**Interfaces:**
- Produces:

```ts
localDay(date: Date): string                    // 'YYYY-MM-DD'
addDays(day: string, count: number): string
type SectionState = 'new' | 'learning' | 'rusty' | 'solid';
type Rating = 'clean' | 'nearly' | 'not-yet';
interface Progress {
  state: SectionState;
  /** Percent of full tempo. Null until first rated. */
  speed: number | null;
  /** "Not yet" answers in a row. */
  misses: number;
  /** Different days rated Clean at 100%, or just Clean for self-rated sections. */
  cleanDays: string[];
  /** Position in 3, 7, 14, 30. */
  reviewStep: number;
  due: string | null;
  lastPracticed: string | null;
}
startProgress(state: 'new' | 'rusty'): Progress
workingSpeed(progress: Progress): number
/** speed is what was actually played; null for a self-rated section. */
rate(progress: Progress, rating: Rating, played: { speed: number | null; today: string }): Progress
setState(progress: Progress, state: SectionState, today: string): Progress
isDue(progress: Progress, today: string): boolean
```

- [ ] **Step 1: Failing tests.**
  - `localDay` uses the local date at 23:59 and 00:01. `addDays('2026-12-30', 3)` is `2027-01-02`; adding across a clock change never skips or repeats a day.
  - Working speed with no speed yet: new 60, rusty 80, solid 100.
  - Clean at 60 gives 65; at 98 or 100 gives 100. Nearly keeps the played speed. One Not yet keeps it; the second in a row lowers it by 10 and starts counting again; Clean or Nearly between them resets the count. Never under 40.
  - The played speed, set by hand, becomes the working speed the rating changes.
  - The first rating of a new section makes it learning. A rusty one stays rusty.
  - Clean at 100% twice on one day leaves it learning; on a second day it is solid, due in 3 days. Clean at 95% doesn't count toward this.
  - Self-rated (speed null): Clean on two different days makes it solid, and speed stays null.
  - Solid and due, Clean at 100%: next due 7, 14, 30, then 30 days from `today`, even when the review is late. Clean before it is due, or below 100%, changes only `lastPracticed`.
  - Solid and rated anything but Clean, due or not: rusty at 80%, clean days cleared, no due date.
  - `setState`: `new` starts over; `rusty` is 80% with clean days cleared; `solid` is due in 3 days; `learning` keeps the speed and clears the due date.
- [ ] **Step 2:** Run `npm test`. Expected: the new tests fail because the modules don't exist.
- [ ] **Step 3:** Implement both.
- [ ] **Step 4:** Run `npm test` and `npm run typecheck`. Expected: pass. Commit: `feat: practice speed and review rules`.

### Task 3: Today's queue

**Files:**
- Create: `src/practice/queue.ts`, `src/practice/queue.test.ts`

**Interfaces:**
- Consumes: Task 2.
- Produces:

```ts
type Minutes = 10 | 20 | 30;
type QueueItem = { kind: 'section'; songId: string; sectionId: string } | { kind: 'play-through'; songId: string };
/** One song as the queue sees it. Songs not yet asked about are left out by the caller. */
interface QueueSong { song: Song; sections: Record<string, Progress>; lastPlayed: string | null }
interface Session { day: string; minutes: Minutes; items: QueueItem[]; position: number }
buildQueue(input: { songs: QueueSong[]; focusSongId: string | null; minutes: Minutes; today: string }): QueueItem[]
/** The saved session if it still fits today, with missing songs and sections dropped; otherwise a new one. */
currentSession(saved: Session | null, input: Parameters<typeof buildQueue>[0]): Session
```

- [ ] **Step 1: Failing tests.** Slots: 10 minutes has 2, 20 has 4, 30 has 6.
  - 20 minutes picks, in order: a warm-up; the focus song's next section; the lowest working speed among learning sections of any song; a play-through.
  - Warm-up: due sections first, longest overdue first; then rusty ones, longest since practiced first. It passes over the focus song's next section unless nothing else qualifies.
  - Focus next: the first section in `learningOrder` that isn't solid and has no clean day today.
  - Lowest speed: self-rated learning sections come after those with a speed, longest since practiced first.
  - Play-through: a song with chords, a tab or a recording whose sections are at least 75% solid; longest since played first, never played before any other. Always last. None available: the slot goes to a section.
  - Empty slots are filled with the focus song's following sections, then with further warm-ups. Nothing appears twice. Fewer candidates than slots gives a shorter list; no songs gives `[]`.
  - 10 minutes gives focus next and a play-through; without a play-through, a warm-up and focus next.
  - Sections in the same tuning (compared by strings, not name) are brought together, in the order each tuning first appears.
  - `currentSession`: same day and length keeps items and position; another day, another length or a finished session builds a new one; an item whose song or section is gone is dropped, and `position` still points at the same item, or the next one if that item went.
- [ ] **Step 2:** Run them. Expected: fail, module missing.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test` and `npm run typecheck`. Expected: pass. Commit: `feat: choose what to practice today`.

### Task 4: Keeping practice history

**Files:**
- Create: `src/storage/database.ts`, `src/storage/practiceStore.ts`, `src/storage/practiceStore.test.ts`
- Modify: `src/storage/songStore.ts`, `src/storage/songStore.test.ts`

**Interfaces:**
- Produces:

```ts
openDatabase(name = 'pick-up-my-guitar'): Promise<IDBPDatabase<Database>>   // version 2
openSongStore(db): SongStore          // gains all(): Promise<Song[]>, which never loads files
openPracticeStore(db): PracticeStore
interface SongRecord {
  songId: string;
  sections: Record<string, Progress>;
  /** Changes made on the iPad. A missing key means: use the pack's. */
  edits: { amp?: Song['amp']; notes: Record<string, string> };
  lastPlayed: string | null;
}
interface Settings {
  focusSongId: string | null; minutes: Minutes; clickVolume: number; countIn: boolean;
  /** The day of the first rating. */
  firstUsed: string | null; lastBackup: string | null; session: Session | null;
}
interface PracticeStore {
  records(): Promise<Map<string, SongRecord>>;
  /** Reads, changes and writes in one transaction. */
  updateRecord(songId: string, change: (record: SongRecord) => SongRecord): Promise<SongRecord>;
  settings(): Promise<Settings>;
  updateSettings(change: (settings: Settings) => Settings): Promise<Settings>;
  restore(records: SongRecord[], settings: Partial<Settings>): Promise<void>;
}
startRecord(song: Song, playedBefore: boolean): SongRecord
/** Sections without history take 'new'. */
progressOf(record: SongRecord, sectionId: string): Progress
/** The pack with the iPad's amp and notes applied. */
withEdits(song: Song, record: SongRecord | undefined): Song
```

- [ ] **Step 1: Failing tests** with `fake-indexeddb`:
  - A version 1 database holding a song with a tab and recording opens as version 2 with all of it intact and no record for that song.
  - Defaults: 20 minutes, click volume 25, count-in on, no focus song.
  - `startRecord`: Yes marks every section rusty, No marks them new.
  - Replacing a pack changes nothing in its record: history for ids that still exist, amp and note edits all remain, and a new section starts as `new`.
  - Removing a song keeps its record and clears it as focus song.
  - Two `updateRecord` calls started together both take effect. A `change` that throws writes nothing.
  - An edited amp of `null` (cleared) is different from no edit.
- [ ] **Step 2:** Run them. Expected: fail.
- [ ] **Step 3: Implement.** Version 2 adds `records` (key `songId`) and `settings` (one entry). The connection closes itself when another window needs to upgrade. `IpadTest.tsx` opens the database the new way until Task 13 removes it.
- [ ] **Step 4:** Run `npm test` and `npm run typecheck`. Expected: pass. Commit: `feat: keep practice history on the device`.

### Task 5: Backup and restore

**Files:**
- Create: `src/storage/backup.ts`, `src/storage/backup.test.ts`

**Interfaces:**
- Produces:

```ts
writeBackup(records: SongRecord[], settings: Settings, today: string): { fileName: string; text: string }
readBackup(text: string): { ok: true; madeOn: string; records: SongRecord[]; settings: Partial<Settings> } | { ok: false; message: string }
backupIsDue(settings: Settings, today: string): boolean
```

- [ ] **Step 1: Failing tests.**
  - Written then read gives equal records. The file is `guitar-practice-2026-12-29.json`, and holds focus song, minutes, click volume and count-in, but not the session.
  - Any other file, cut-short text, or a wrong field gives `This file isn't a practice backup, or it's damaged. Nothing was changed.` A newer `backupVersion` gives `This backup was made with a newer version of the app. Refresh the app and try again.`
  - Restoring replaces the records in the file and leaves other songs' records alone. A record for a song not on the iPad is kept for when it is added.
  - Due when 14 days have passed since `lastBackup`, or since `firstUsed` when there has never been one. Not due before anything has been practiced.
- [ ] **Step 2:** Run them. Expected: fail, module missing.
- [ ] **Step 3: Implement**, checking the file with zod.
- [ ] **Step 4:** Run `npm test` and `npm run typecheck`. Expected: pass. Commit: `feat: back up and restore practice history`.

### Task 6: Reading and showing chords

**Files:**
- Create: `src/song/chordPro.ts`, `src/song/chordShapes.ts`, and a `.test.ts` beside each

**Interfaces:**
- Produces:

```ts
type ChordLine =
  | { kind: 'line'; pieces: { chord: string | null; text: string }[] }
  | { kind: 'comment'; text: string }
  | { kind: 'blank' };
readChordPro(text: string): ChordLine[]
chordNames(text: string): string[]              // different chords, in the order first played
type Shape = Song['chordShapes'][number];       // frets are counted from the nut; baseFret is the first fret drawn
shapeFor(name: string, song: Pick<Song, 'tuning' | 'chordShapes'>): Shape | null
```

- [ ] **Step 1: Failing tests.**
  - `[C]la la  [G]la` gives pieces `C`/`la la  ` and `G`/`la`. Words before the first chord have a null chord. A chord line alone gives pieces with empty text. `{comment: softly}` is a comment; other directives are left out. An unclosed `[` is words. `N.C.` is shown but isn't in `chordNames`.
  - The pack's own shape wins over the built-in one.
  - **Every built-in shape is right:** for each root and each quality below, the notes it sounds in Standard are only notes of that chord, include its root and third (or its fourth or second for sus, fifth for power chords), and have the root lowest. Qualities: major, `m`, `7`, `m7`, `maj7`, `sus2`, `sus4`, `5`, `dim`, `m7b5`, `6`, `add9`.
  - Common open shapes are used where they exist: `C` is `x32010`, `G` is `320003`, `D` is `xx0232`, `F` is `133211`.
  - `C#` and `Db` give the same shape. `CM7`, `Cmaj7` and `CΔ` match; so do `Cmin` and `Cm`.
  - `G/B`, `D/F#`, `C/G`, `Am/G` and `C/B` have shapes. Any other slash chord, and any unknown chord, gives `null`.
  - In Eb standard, shapes are the same as in Standard. In Drop D, `C` (low string unused) has a shape and `G` is `null`. In Open G, `C` is `null`.
- [ ] **Step 2:** Run them. Expected: fail, modules missing.
- [ ] **Step 3: Implement.** A table of open shapes, then movable shapes on the low E and A strings, whichever sits lower on the neck. A built-in shape is used only when every string it sounds is tuned the same distance from Standard.
- [ ] **Step 4:** Run `npm test` and `npm run typecheck`. Expected: pass. Commit: `feat: read chords and look up fingerings`.

### Task 7: What a section can do, and when things happen

**Files:**
- Create: `src/song/heard.ts`, `src/song/material.ts`, `src/song/timeline.ts`, and a `.test.ts` beside each
- Modify: `src/maker/packDraft.ts` (use the moved `heardRanges`)

**Interfaces:**
- Consumes: Task 6, `PlayedBar`.
- Produces:

```ts
heardRanges(ranges: Occurrence['bars'][], played: PlayedBar[]): ({ start: number; end: number } | null)[]   // moved, unchanged
interface SectionMaterial {
  occurrence: Occurrence | null; occurrenceIndex: number | null;
  /** Best first. */
  views: ('tab' | 'chords' | 'lesson')[];
  loops: 'tab' | 'recording' | 'chords' | 'lesson' | null;
  selfRated: boolean;
  /** Whether the recording can be heard while the tab loops. */
  tabHasRecording: boolean;
}
materialOf(song: Song, sectionId: string): SectionMaterial
interface TimedLine { line: number; startMs: number; endMs: number; chords: { piece: number; startMs: number }[] }
/** Full speed, from 0. */
lineTimes(chordPro: string, lengthMs: number): TimedLine[]
/** lengthBars, or two bars per line, at four beats a bar. Null without a tempo. */
estimatedLength(occurrence: Occurrence, tempo: number | null): number | null
interface SongTimeline { source: 'recording' | 'tempo' | 'by-hand'; parts: ({ startMs: number; endMs: number } | null)[] }
timelineOf(song: Song): SongTimeline
partAt(timeline: SongTimeline, ms: number): number | null
```

- [ ] **Step 1: Failing tests.**
  - `materialOf` uses `practiceOccurrence`, else the section's first occurrence. The spec's table: bars or a recording range loop, with a speed; chords with a tempo loop, with a speed; chords without a tempo don't loop and are self-rated; a lesson alone is self-rated.
  - A section with bars and chords shows the tab first and offers the chords. A recording range with chords and no bars loops the recording and shows the chords. `tabHasRecording` needs a recording and at least two sync points.
  - `lineTimes` splits the length evenly among lines with words or chords, skipping blanks and comments, and splits each line evenly among its chords. A line without chords keeps its time.
  - `estimatedLength`: 8 bars at 120 is 16,000 ms; a missing `lengthBars` with three lines counts six bars.
  - `timelineOf`: a recording with marked parts uses their times; otherwise a tempo adds up estimated lengths; otherwise `by-hand`. Parts with no known place are `null`.
  - `partAt` before the first part gives `null`; in a gap it gives the part last started; after the end, the last part.
- [ ] **Step 2:** Run them. Expected: fail, modules missing.
- [ ] **Step 3:** Implement. The existing `packDraft` tests must pass unchanged.
- [ ] **Step 4:** Run `npm test` and `npm run typecheck`. Expected: pass. Commit: `feat: work out what a section can play`.

### Task 8: The players

**Files:**
- Create: `src/players/player.ts`, `sounds.ts`, `chordPlayer.ts`, `recordingPlayer.ts`, `tabPlayer.ts`, `lessonPlayer.ts` in `src/players/`; tests `player.test.ts`, `sounds.test.ts` and `chordPlayer.test.ts`

**Interfaces:**
- Produces:

```ts
interface PlayerState {
  ready: boolean; playing: boolean; countingIn: boolean;
  /** Full-speed ms: in the recording, else from the start of what is played. */
  positionMs: number;
  loops: number; error: string | null;
}
interface Player {
  getState(): PlayerState;
  subscribe(listener: () => void): () => void;
  /** Call only from a tap: iPadOS blocks sound that isn't started by one. */
  play(): void; pause(): void; seek(ms: number): void;
  setSpeed(percent: number): void;
  setLooping(on: boolean): void;
  setClick(volume: number): void;       // 0 is off; the same 1 to 40 scale as clickVolume
  setCountIn(on: boolean): void;
  destroy(): void;
}
createStore(initial: PlayerState): { get; set(change: Partial<PlayerState>): void; subscribe }
noteFrequency(note: string): number
playTone(note: string): void
clickTimes(options: { bpm: number; percent: number; fromMs: number; toMs: number }): number[]   // full-speed ms of each beat
chordPlayer(options: { tempo: number; lengthMs: number; clock?: Clock }): Player
recordingPlayer(options: { bytes: Uint8Array; name: string; range: { startMs; endMs } | null }): Player
tabPlayer(options: { pack: Pack; occurrenceIndex: number | null; host: HTMLElement; scroller: HTMLElement }):
  Player & { setSource(source: 'recording' | 'tab'): void; heardBar(): number | null }
lessonPlayer(options: { lesson: NonNullable<Section['lesson']>; host: HTMLElement }): Player & { rate(): number }
```

- [ ] **Step 1: Failing tests** for the parts that need no sound, using a fake `Clock`: `noteFrequency('A4')` is 440 and `Eb2` is 77.78; `clickTimes` at 120 gives 0, 500, 1000...; the chord player counts a loop each time it passes the end, runs at 60% of real time at 60%, keeps its place when the speed changes, and ends paused at the start when not looping; `subscribe` reports each change once.
- [ ] **Step 2:** Run them. Expected: fail, modules missing.
- [ ] **Step 3: Implement the sounds and chord player.** Web Audio, scheduled 100 ms ahead so a busy screen doesn't shift a click. Reference tones have harmonics, because an iPad speaker barely plays 78 Hz. The page asks to play through the silent switch, as the test page does.
- [ ] **Step 4: Implement the recording and tab players** from Blocks C and D of `src/spike/IpadTest.tsx`, keeping its muting, click volume and per-frame loop check. The tab loops the heard bars of its occurrence. Dragging and tapping the tab don't change the range. alphaTab has no count-in while a recording plays, so every player uses our own: four clicks at the current speed, then play. Because iPadOS only allows sound from a tap, the tap itself starts and at once pauses the audio before the clicks.
- [ ] **Step 5: Implement the lesson player** with YouTube's own IFrame player, loaded only when a lesson is opened. It repeats between start and end, at the nearest speed `getAvailablePlaybackRates` offers. Offline, or blocked: `Lessons need an internet connection.` An unavailable video: `YouTube can't play this lesson.`
- [ ] **Step 6: Check in a real browser** on a temporary page, with a made-up tab with a repeat and a made-up recording: 60% speed keeps pitch, the cursor is within 100 ms of true bar times, loops count to 4, count-in works with the recording, and an interruption (`pause` fired by the browser) leaves `playing` false. Expected: no console errors.
- [ ] **Step 7:** Run all checks and commit: `feat: players for tabs, recordings, chords and lessons`.

### Task 9: Screens: songs, song page and backup

**Needs:** the owner's approval of Task 1.

**Files:**
- Create: `src/app/PracticeApp.tsx`, `useSongs.ts`, `Library.tsx`, `SongPage.tsx`, `AddSong.tsx`, `Backup.tsx`, `ChordSheet.tsx`, `ChordDiagram.tsx`, `app.css` in `src/app/`; `playwright.config.ts`, `e2e/packs.ts`, `e2e/songs.spec.ts`
- Modify: `src/App.tsx`, `src/main.tsx`, `package.json`, `vite.config.ts`, `.github/workflows/ci.yml`

**Interfaces:**
- Produces: routes `#/`, `#/library`, `#/song/:id`, `#/song/:id/practice/:sectionId`, `#/find`, `#/find/:id`, `#/play/:id`, `#/session`, `#/backup`, with ids URL-encoded; `ChordSheet({ text, song, activeLine?, onLine? })`; `e2e/packs.ts` builds made-up packs with `writePack`.

- [ ] **Step 1: Shell.** Unknown routes and missing songs go to a plain message with a link home. On `vite:preloadError`, reload once (remembered in `sessionStorage`), staying on the same route.
- [ ] **Step 2: Add song.** File picker, `readPack`, then **Have you played this before?** Yes or No. Songs already on the iPad with no record are asked the same question when opened, and Today says how many are waiting. If a record already exists, don't ask. The first song becomes the focus song. An existing song asks `Replace "La La"? Your practice history is kept.` A full iPad: `This iPad is out of space. Nothing was changed.`
- [ ] **Step 3: Library and song page.** Search by title or artist, ignoring case and accents. Each row shows tuning and how many sections are solid. The song page shows tuning, capo, amp, sections with state and speed, and chords; it can set the focus song, change a section's state, edit amp and notes, start practice or play-along, and remove the song after asking.
- [ ] **Step 4: Backup.** **Back up** uses the share sheet when `navigator.canShare` accepts the file, otherwise a download; `lastBackup` changes only if sharing wasn't cancelled. **Restore** shows the backup's date and asks before replacing.
- [ ] **Step 5: Browser tests** with Playwright's WebKit and Chromium, against the built site: add a pack and see it in the library after a reload; replace it and keep history; a damaged file changes nothing; back up, clear the site's data, restore, add the pack again, and see the same speed. Script: `npm run test:browser`. CI runs it after the build; Vercel's build doesn't.
- [ ] **Step 6:** Run all checks and commit: `feat: song library, song page and backup`.

### Task 10: Screens: section practice and I forgot a part

**Files:**
- Create: `src/app/SectionPractice.tsx`, `src/app/usePlayer.ts`, `src/app/useWakeLock.ts`, `src/app/FindPart.tsx`, `e2e/practice.spec.ts`

**Interfaces:**
- Consumes: Tasks 2, 4 and 6 to 9.
- Produces: `SectionPractice({ pack, record, sectionId, mode, onRated })`, where `mode` is `'practice' | 'look-up'`.

- [ ] **Step 1: Practice screen.** Opens on the best view at the working speed with looping on. Controls: play and pause, speed down and up by 5 between 40% and 100%, loop, metronome, count-in, and recording or tab sound; a control that can't work for this section isn't shown. A recording without a tab has no metronome, because its beats aren't known. A tab with fewer than two marks plays tab sound and says `The recording isn't marked, so it can't follow the tab. Mark it in the pack maker.` Other views are one tap away. Notes, tuning, capo and amp stay visible.
- [ ] **Step 2: Rating.** **Clean / Nearly / Not yet**, lit after four loops. A tap saves at once, shows the next speed, applies it without stopping and starts the loop count again. **Undo** restores the previous progress. Self-rated sections have the buttons without a speed.
- [ ] **Step 3: Interruptions.** The screen stays awake while practicing, and asks again when the app comes back to the front. When the app is hidden, playback pauses.
- [ ] **Step 4: I forgot a part.** Songs, then sections and chords; a section opens in `look-up` mode, a chord opens its diagram. No rating buttons, and nothing is saved. **Practice this** marks the section rusty and opens practice. A chord without a shape says `No fingering for this chord in this tuning. Add one in the pack maker.`
- [ ] **Step 5: Browser tests:** from Today, a forgotten section is on screen two taps after **I forgot a part**, and its history is unchanged; Clean at 60% shows 65% and survives a reload; Undo puts back 60%; a chords-only song without a tempo shows chords and rating buttons but no speed.
- [ ] **Step 6:** Run all checks and commit: `feat: practice a section and find a forgotten part`.

### Task 11: Screens: Today

**Files:**
- Create: `src/app/Today.tsx`, `src/app/SessionRun.tsx`, `src/app/TuningCheck.tsx`, `e2e/today.spec.ts`
- Modify: `src/App.tsx` (Today replaces the placeholder home page)

- [ ] **Step 1: Today**, as in the spec's drawing: session length, items with state and last speed, tuning and amp for the first, **Start** (or **Carry on**), **I forgot a part** and **Just play a song**. No songs: **Add song** and a link to the pack maker. When due: `It's been two weeks. Back up your practice history?`
- [ ] **Step 2: Session.** **Start** opens the first item directly. After five minutes on an item, **Next** lights up; it never moves on by itself. **Skip** and **Next** both move on, and nothing is recorded for a skipped item. The position is saved after each, so closing the app loses nothing. The end says what was practiced and offers another session.
- [ ] **Step 3: Tuning.** Before the first item, and whenever the strings differ from the item before, show the tuning's name, each string's note and a tone per string, with **I'm in tune**. When only the capo differs, say that instead.
- [ ] **Step 4: Browser tests:** a session starts, skips and carries on after a reload; removing a song mid-session drops its items; with the clock moved to tomorrow a new session is built; a tuning change is announced.
- [ ] **Step 5:** Run all checks and commit: `feat: today's practice session`.

### Task 12: Screens: play-along

**Files:**
- Create: `src/app/PlayAlong.tsx`, `src/app/SongPicker.tsx`, `e2e/play-along.spec.ts`

- [ ] **Step 1: Screen.** Large lyrics and chords, the current section's name, and what comes next. Controls: play and pause, back one section, speed; plus **Finish**. When no part has chords and there is a tab, show the tab for the whole song instead, with the same section names.
- [ ] **Step 2: Following.** From `timelineOf`: the recording; otherwise the tempo, labeled `Timing is estimated. Tap a line to jump to it.`; otherwise scrolling by hand with no play button. The current line stays in the upper third. Scrolling by hand stops following until **Follow** or a line is tapped.
- [ ] **Step 3: Afterwards.** Reaching the end or **Finish** asks **Which sections were rough?** with one button per section and **None**. Chosen ones become rusty. `lastPlayed` is saved either way, but not when leaving with Back.
- [ ] **Step 4: Browser tests:** a tempo-only song moves on to its second section on time at 100% and 60%; tapping a line jumps; marking one section rough makes only that one rusty.
- [ ] **Step 5:** Run all checks and commit: `feat: play along with a whole song`.

### Task 13: Custom chord shapes, and removing the test page

**Files:**
- Create: `src/maker/ChordShapes.tsx`; modify `src/maker/draft.ts` and its test, `src/maker/Maker.tsx`
- Delete: `src/spike/`; modify `src/App.tsx`, `src/tab/playedBars.ts` and its test (`markingWarning` goes), `README.md`

- [ ] **Step 1: Failing test** for `setChordShape(draft: Draft, name: string, shape: Shape | null): Draft`: adds, replaces and removes by name, leaving the given draft unchanged.
- [ ] **Step 2: Implement**, then add a "Chord shapes" part to the maker's details step: the song's chords with their diagrams, those without one first, and six boxes to type frets, where `x` is unplayed. `baseFret` is worked out from the frets.
- [ ] **Step 3:** Delete the test page and its link. Update the README's status and commands.
- [ ] **Step 4:** Check in a browser: a shape made in the maker is the one shown in the practice app. Run all checks and commit: `feat: custom chord shapes, and remove the iPad test page`.

### Task 14: The real iPad

- [ ] **Step 1:** Final whole-branch review and fixes. Write `docs/practice-checklist.md`, a short iPad checklist: songs already there survive the update; start to playing takes under 30 seconds; 60% loop with the recording; count-in and metronome are audible with the silent switch on; the screen stays awake; locking and unlocking; airplane mode; the backup file reaches Files and restores.
- [ ] **Step 2: Stop.** Give the owner the branch's preview link and the checklist. The preview is a different address with its own empty storage, so their songs won't be there and must be added again; the saved-songs check waits for the live site.
- [ ] **Step 3:** Fix what they find, then ask to merge. Watch the checks and the live site, and ask the owner to confirm their songs are still there.
- [ ] **Step 4:** Record results in the checklist, song names only. Plan 4, the demo and first week of use, is written next.
