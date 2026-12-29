# Plan 2: Pack Maker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On a computer, the owner turns a tab, a recording, pasted chords or a lesson link into a song pack the iPad can open: about 5 minutes for a chords-only song, about 15 with a tab and recording.

**Architecture:** One `Draft` object holds the unfinished song. Plain TypeScript modules read material into it, edit it and turn it into a pack; React components in `src/maker/` only show it and call those modules. The draft is saved in the browser as it changes.

**Tech Stack:** As Plan 1: React, TypeScript, Vite, alphaTab, zod, fflate, idb, Vitest. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-28-song-packs-and-practice-design.md`, mainly "Song packs" and "Pack maker".

## Where this fits

Plan 2 of 4. All five iPad checks passed (`docs/ipad-test.md`), so packs keep alphaTab sync points and recordings. The test page stays until Plan 3 replaces it.

Left for Plan 3: custom chord shapes, because they need the chord diagrams built there. The maker keeps any a pack already has.

## Global Constraints

- Node 24, and the exact package versions already pinned. No new dependencies.
- "The public repo and site contain code and demo content only." Tests use small made-up songs built in code.
- "No file is ever uploaded to a server." No analytics. The maker makes no request beyond the site's own files, and works offline.
- "Anything not found is shown as a blank to fill, never guessed; the two-bar line length is the one assumption, and it is labeled as such." Difficulty is an estimate and is labeled so.
- Designed for a computer browser. alphaTab's logo stays visible.
- Mockups go to the owner before screens are built (Task 1).
- Work on branch `plan-2-pack-maker`. Commit as `77290887+NLeebs@users.noreply.github.com`. Push over HTTPS; don't use `gh` or SSH. Merge to `main` only with the owner's OK.

## Review Focus

1. The browser tab is closed or reloaded halfway through: the draft comes back, files included. (Tasks 7, 8)
2. A tab has no section markers, as many don't: the owner can name parts by clicking bars, without retyping anything. (Tasks 4, 9)
3. A pack is reopened to fix one thing: section ids don't change, so practice history on the iPad survives. (Tasks 6, 7)
4. Text pasted from a website has odd spaces, Windows line endings, tab characters or lines of text tab: chords still land over the right words. (Task 3)
5. The tab has repeats and alternate endings: play order and bar marks follow what is heard, not what is written. (Tasks 4, 5)

## File Structure

| File | Responsibility |
|---|---|
| `src/tab/playedBars.ts` | Bars in the order heard, and sync points (moved from `src/spike/sync.ts`) |
| `src/tab/tuning.ts` | Named tunings, and the tuning of a track |
| `src/tab/TabView.tsx` | Draws a tab and reports a clicked bar |
| `src/maker/draft.ts` | `Draft` types, adding material, editing sections and order |
| `src/maker/chordText.ts` | Pasted chords and ChordPro to material |
| `src/maker/tabMaterial.ts` | An alphaTab score to material, with difficulty |
| `src/maker/timing.ts` | Marks to times, tap tempo |
| `src/maker/lesson.ts` | YouTube links and times like `1:23` |
| `src/maker/packDraft.ts` | Draft to pack, and pack to draft |
| `src/maker/draftStore.ts` | The unfinished draft in IndexedDB |
| `src/maker/Maker.tsx` and one component per step | The screens |

---

### Task 1: Mockup for the owner

**Files:** none in the repo.

- [x] **Step 1:** Make a clickable HTML mockup with made-up content, at 1280 px wide: one scrolling page with the six steps from the spec (Add what you have, Check the draft, Check the timing, Mark the recording, Add the sound, Export) and a side panel, always visible, listing what is still missing. Show three states: empty, chords-only, and tab with recording.
- [x] **Step 2:** Send it to the owner. Tasks 2 to 7 don't depend on it and continue meanwhile. **Do not start Task 8 without approval.** Record requested changes under this task.

Approved 2026-12-29. One change from the mockup: parts that come from a tab have no move or remove buttons in the play order, because the tab sets their order.

### Task 2: Tighten the pack format

**Files:**
- Modify: `src/pack/schema.ts`, `src/pack/packFile.ts`, `scripts/check-content.mjs`, `.gitignore`
- Create: `src/tab/tuning.ts`, `src/tab/tuning.test.ts`; move `src/spike/sync.ts` and its test to `src/tab/playedBars.ts` and `.test.ts`
- Modify: `src/spike/IpadTest.tsx` (imports only)
- Test: the existing tests beside each file

**Interfaces:**
- Produces: `playedBars(score): PlayedBar[]` and `syncPointFor(played, heardBar, seconds)`, unchanged; `TUNINGS: Song['tuning'][]`; `tuningOf(track: alphaTab.model.Track): Song['tuning'] | null`.

- [ ] **Step 1: Failing tests.**
  - `schema.test.ts`: `files.tab` must match `/^tab(\.[a-z0-9]+)?$/` and `files.recording` `/^recording(\.[a-z0-9]+)?$/`; `song.json`, `../x.gp5` and `recording.mp3` as the tab name are refused.
  - `check-content.test.mjs`: also refuses `.opus .wma .mp4 .caf .ptb .tab .m4p .m4b`, in any letter case.
  - `tuning.test.ts`: a standard-tuned track gives `{ name: 'Standard', strings: ['E2','A2','D3','G3','B3','E4'] }`; low D gives `Drop D`; an unlisted tuning is named by its notes joined with spaces; a bass (4 strings) or drum track gives `null`.
- [ ] **Step 2:** Run `npm test`. Expected: the new tests fail, all others pass.
- [ ] **Step 3: Implement.** `TUNINGS`, low to high: Standard; Eb standard `Eb2 Ab2 Db3 Gb3 Bb3 Eb4`; D standard `D2 G2 C3 F3 A3 D4`; Drop D `D2 A2 D3 G3 B3 E4`; Drop Db `Db2 Ab2 Db3 Gb3 Bb3 Eb4`; DADGAD `D2 A2 D3 G3 A3 D4`; Open G `D2 G2 D3 G3 B3 D4`; Open D `D2 A2 D3 Gb3 A3 D4`. `tuningOf` matches on notes, not on the file's own name. Add the same types to `.gitignore`.
- [ ] **Step 4:** Run `npm test`, `npm run typecheck`, `npm run check-content`. Expected: all pass.
- [ ] **Step 5:** Commit: `feat: stricter pack file names and named tunings`.

### Task 3: Draft and pasted chords

**Files:**
- Create: `src/maker/draft.ts`, `src/maker/draft.test.ts`, `src/maker/chordText.ts`, `src/maker/chordText.test.ts`

**Interfaces:**
- Produces:

```ts
interface DraftSection extends Omit<Section, 'practiceOccurrence'> { practiceKey: string | null }
interface DraftOccurrence {
  key: string; sectionId: string; chordPro: string | null; lengthBars: number | null;
  bars: { start: number; end: number } | null;
  /** 0-based position in the bars as heard. Null without a tab. */
  heard: { start: number; end: number } | null;
  /** Marked by hand, only for songs without a tab. */
  startMs: number | null;
}
interface Draft {
  id: string; title: string; artist: string; key: string; tempo: number | null; capo: number;
  tuning: Song['tuning'] | null; amp: Song['amp']; chordShapes: Song['chordShapes'];
  sections: DraftSection[]; playOrder: DraftOccurrence[];
  /** Null means automatic: easiest first. */
  learningOrder: string[] | null;
  tab: { name: string; bytes: Uint8Array; trackIndex: number } | null;
  recording: { name: string; bytes: Uint8Array; durationMs: number } | null;
  marks: { heardBar: number; ms: number }[];   // heardBar counts from 1
}
/** What one source found. Missing fields were not in it. */
interface Material {
  title?: string; artist?: string; key?: string; tempo?: number; capo?: number; tuning?: Song['tuning'];
  parts: { name: string; kind: Section['kind']; difficulty: number; chordPro?: string; lengthBars?: number;
           bars?: DraftOccurrence['bars']; heard?: DraftOccurrence['heard'] }[];
}
emptyDraft(): Draft
addMaterial(draft: Draft, material: Material): Draft
setTab(draft: Draft, tab: Draft['tab'], material: Material): Draft   // a new tab file
renameSection(draft: Draft, id: string, name: string): Draft
mergeSections(draft: Draft, fromId: string, intoId: string): Draft
learningOrderOf(draft: Draft): string[]
readChordText(text: string): Material & { notices: string[] }
```

- [ ] **Step 1: Failing tests for `readChordText`**, each with made-up words:
  - `"C      G\nla la  la"` gives chordPro `[C]la la  [G]la`; a chord past the end of the words is kept, after padding with spaces.
  - The same text with `\r\n`, a non-breaking space, or a tab character (8-column stops) gives the same result.
  - A chord line alone gives `[C] [G] [Am]`. `Am I la la` is words, not chords. `F#m7b5`, `Bbmaj7`, `Dsus4`, `C/G`, `N.C.` are chords; `|`, `%`, `-` and `x2` may sit in a chord line.
  - `[Chorus]`, `Chorus:` and `{start_of_chorus}` are headings; `[C]` on its own line is a chord.
  - `[Verse 1]` and `[Verse 2]` with the same chords in the same order both come out named `Verse`; with different chords they keep their own names.
  - `[Chorus x2]` gives two parts. An empty `[Chorus]` after a full one repeats its words.
  - `{title: La La}`, `{artist: Nobody}`, `{key: G}`, `{capo: 2}`, `{tempo: 96}` fill those fields. ChordPro lines pass through unchanged.
  - Lines such as `e|--3--0--|` are left out, with the notice `Skipped 6 lines of text tab. Add a tab file instead.`
  - Text before any heading becomes `Part 1`. Empty text gives no parts.
  - `lengthBars` is 2 for each line that has words or chords.
  - Difficulty: 1 for up to three different chords, all from `C A G E D Am Em Dm`; 2 when all are from that list plus `A7 B7 C7 D7 E7 G7 Cadd9 Dsus2 Dsus4 Asus2 Asus4 Em7 Am7 Fmaj7`; otherwise 3.
- [ ] **Step 2: Failing tests for the draft.**
  - Material fills only blank fields: a title the owner typed is never replaced.
  - Parts with the same name, ignoring case, become one section with several occurrences. A shared section takes the highest difficulty of its parts.
  - Section ids are slugs of the name (`verse`, `verse-2` when taken) and never change after creation.
  - Adding chords to a draft that has a tab: walking forward, each part joins the next occurrence with the same name that has no chords; a part with no match goes in after the last one joined. The same rule applies the other way round.
  - Material with bars replaces all old bars and `heard`; material with chords replaces all old chords. Occurrences left with nothing are dropped, sections with matching names keep their ids, and a section with no occurrences left stays only if it has notes or a lesson. Bar marks are kept.
  - `setTab` does the same and also clears the bar marks, because they belong to the old tab.
  - `renameSection` keeps the id, history and occurrences. Renaming to a name already in use merges the two. `mergeSections` keeps the `into` section's id and details, and moves the other's occurrences to it in place.
  - `learningOrderOf`: easiest first, ties in song order; a hand-made order is kept, gains new sections at the end and loses removed ones.
- [ ] **Step 3:** Run `npm test`. Expected: the new tests fail because the modules don't exist.
- [ ] **Step 4: Implement both.** Chord pattern: `/^\(?[A-G][#b]?(?:maj|min|dim|aug|sus|add|m|M|\+|°|ø)?\d*(?:(?:maj|sus|add|no|[#b+-])\d+)*(?:\/[A-G][#b]?)?\)?$/`. A line is a chord line when every word is a chord or a filler and at least one is a chord. Draft functions return a new draft and never change the one given.
- [ ] **Step 5:** Run `npm test` and `npm run typecheck`. Expected: pass. Commit: `feat: draft songs and pasted chords`.

### Task 4: Reading a tab

**Files:**
- Create: `src/maker/tabMaterial.ts`, `src/maker/tabMaterial.test.ts`

**Interfaces:**
- Consumes: `playedBars`, `tuningOf`, `Material`.
- Produces:

```ts
interface Marker { bar: number; name: string }            // written bar, 0-based
markersIn(score): Marker[]                                // from the file, used once when the tab is added
markersOf(draft: Draft): Marker[]                         // from the draft, used for every later edit
guitarTracks(score): { index: number; name: string }[]    // six strings, not percussion
readTab(score, trackIndex: number, markers: Marker[]): Material
```

- [ ] **Step 1: Failing tests**, building scores from alphaTex:
  - Title, artist, tempo, capo and tuning come through; a blank title is left out, not set to `''`.
  - Markers `Intro` at bar 0 and `Verse` at bar 2 of a 4-bar song give parts with bars `0–1` and `2–3`.
  - No markers: one part named `Whole song`. Bars before the first marker: a part named `Start`.
  - A verse played twice by a repeat gives two `Verse` parts, both bars `0–3`, heard `0–3` and `4–7`.
  - With alternate endings (bars 0–2 and 3, then 0–2 and 4), the second pass is one part with bars `0–4`: a forward skip stays in the same part, a jump back starts a new one.
  - Kind: `solo` when the name contains `solo` or `lead`; `chords` when more than half the sounding beats have three or more notes; otherwise `riff`.
  - Difficulty from sounding beats per second at full tempo: under 2 is 1, under 4 is 2, under 6 is 3, under 9 is 4, otherwise 5. Tied and rest beats don't count.
  - `guitarTracks` leaves out bass and drums.
  - `markersOf` after `readTab` and `addMaterial` gives back the markers used, and gives the new name after `renameSection`. Reading the tab again with them changes nothing in the draft.
- [ ] **Step 2:** Run the file's tests. Expected: fail, module missing.
- [ ] **Step 3: Implement.** Walk `playedBars(score)`; start a part at a bar with a marker, or when the next bar's index isn't higher than the last. After a jump back, the part takes the name of the marker region the bar is written in.
- [ ] **Step 4:** Run `npm test` and `npm run typecheck`. Expected: pass. Commit: `feat: draft a song from a tab`.

### Task 5: Timing and lesson links

**Files:**
- Create: `src/maker/timing.ts`, `src/maker/timing.test.ts`, `src/maker/lesson.ts`, `src/maker/lesson.test.ts`

**Interfaces:**
- Produces:

```ts
timeOfHeardBar(marks: Draft['marks'], heardBar: number): number | null   // ms; heardBar from 1, may be fractional
heardBarAt(marks: Draft['marks'], ms: number): number | null
recordingRanges(draft: Draft): ({ startMs: number; endMs: number } | null)[]   // one per playOrder entry
tapTempo(tapsMs: number[]): number | null
parseLessonLink(text: string): { videoId: string; startSec: number } | null
parseTime(text: string): number | null
formatTime(seconds: number): string
```

- [ ] **Step 1: Failing tests.**
  - Marks at bar 1 = 2000 ms and bar 5 = 10000 ms put bar 3 at 6000; bar 7, past the last mark, continues at the last pace (14000). Fewer than two marks gives `null`. Never below 0. `heardBarAt` is the reverse.
  - Marks given out of order are sorted. Marking a bar again replaces its old mark.
  - With a tab, ranges come from `heard`: start of its first bar to the start of the bar after its last, capped at the recording's length. Without a tab, each runs from its `startMs` to the next marked start, and the last to the end. Unmarked occurrences are `null`.
  - `tapTempo`: taps 500 ms apart give 120; fewer than four taps give `null`; a gap over 2 seconds starts again; the result is a whole number from 20 to 400.
  - Links: `youtube.com/watch?v=ID&t=90s`, `youtu.be/ID?t=1m30s`, `/embed/ID?start=90`, `/shorts/ID`, `m.youtube.com`, and without `https://`. An id is 11 of `[A-Za-z0-9_-]`. Other sites give `null`, including `youtube.com.example.com`.
  - `parseTime('1:23')` is 83, `'83'` is 83, `'1:02:03'` is 3723, `'1:75'` and `'abc'` are `null`.
- [ ] **Step 2:** Run them. Expected: fail, modules missing.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test` and `npm run typecheck`. Expected: pass. Commit: `feat: recording marks, tap tempo and lesson links`.

### Task 6: Draft to pack and back

**Files:**
- Create: `src/maker/packDraft.ts`, `src/maker/packDraft.test.ts`

**Interfaces:**
- Consumes: Tasks 3 to 5, `writePack`, `readPack`, `packedName`, `syncPointFor`.
- Produces:

```ts
checkDraft(draft: Draft): { missing: string[]; warnings: string[] }
/** `played` is the tab's bars as heard, or [] without a tab. */
exportPack(draft: Draft, played: PlayedBar[]): { ok: true; bytes: Uint8Array; fileName: string } | { ok: false; missing: string[] }
openPack(bytes: Uint8Array, playedOf: (tab: Uint8Array) => PlayedBar[]): { ok: true; draft: Draft } | { ok: false; message: string }
```

- [ ] **Step 1: Failing tests.**
  - An empty draft is missing exactly: `A title`, `A tuning`, `One part with chords, a tab, a recording or a lesson`.
  - Title, tuning and one section with only a lesson exports, and `readPack` opens it.
  - **Round trip:** a full pack (tab with a repeat, recording, marks, chords, amp, lesson, chord shapes, a chosen practice occurrence) opened and exported unchanged gives an equal `song` and equal file bytes. The same holds for a chords-only pack with marked sections.
  - Renaming a section after reopening keeps its id and the song's id.
  - `practiceKey` still points at the same occurrence after another is inserted before it.
  - Warnings, not blocks: `Mark at least two bars so the tab can follow the recording.` for a tab and recording with fewer than two marks; `Bars after 17 are estimated. Mark one near the end to be sure.` when the last mark is over 30 seconds before the recording ends.
  - File name: `La La - Nobody.zip`; without an artist `La La.zip`; characters from `\/:*?"<>|` are removed; if nothing is left, `song.zip`.
  - A pack over 100 MB is not exported; the reason is `This song is over 100 MB. Use a smaller recording, such as an MP3.`
- [ ] **Step 2:** Run them. Expected: fail, module missing.
- [ ] **Step 3: Implement.** `exportPack` checks its result with `readPack` before returning it. With fewer than two marks, `syncPoints` is empty. `openPack` rebuilds `heard` by matching each occurrence's bars, in order, against the played bars.
- [ ] **Step 4:** Run `npm test` and `npm run typecheck`. Expected: pass. Commit: `feat: export and reopen packs`.

### Task 7: Keeping the unfinished draft

**Files:**
- Create: `src/maker/draftStore.ts`, `src/maker/draftStore.test.ts`

**Interfaces:**
- Produces: `openDraftStore(name = 'pick-up-my-guitar-maker'): Promise<{ load(): Promise<Draft | null>; save(draft: Draft): Promise<'saved' | 'storage-full'>; clear(): Promise<void>; close(): void }>`

- [ ] **Step 1: Failing tests** with `fake-indexeddb`: a draft with a tab, recording and marks comes back equal after closing and reopening; saving again replaces it; a cleared store loads `null`; a full disk returns `storage-full` and keeps the last saved draft whole; two saves started together end with the later one.
- [ ] **Step 2:** Run them. Expected: fail, module missing.
- [ ] **Step 3: Implement.** Its own database, separate from the iPad's songs. Files go in a separate store and are rewritten only when they change, so typing a title never rewrites the audio.
- [ ] **Step 4:** Run `npm test` and `npm run typecheck`. Expected: pass. Commit: `feat: keep the unfinished song`.

### Task 8: Screens: add and check a chords-only song

**Needs:** the owner's approval of Task 1.

**Files:**
- Create: `src/maker/Maker.tsx`, `src/maker/AddMaterial.tsx`, `src/maker/SongDetails.tsx`, `src/maker/SectionList.tsx`, `src/maker/SoundAndExport.tsx`, `src/maker/maker.css`
- Modify: `src/App.tsx` (lazy `#/maker` route, and a **Make a song pack** link on the home page)

**Interfaces:**
- Consumes: Tasks 3 to 7.
- Produces: each step component takes `{ draft: Draft; onChange(update: (draft: Draft) => Draft): void }`.

- [ ] **Step 1: Shell.** Load the saved draft on opening and save half a second after each change, showing `Saved in this browser` or, when full, `This browser is out of space. Export now to keep your work.` **New song** and opening another pack ask first when there is a draft.
- [ ] **Step 2: Add what you have.** A box for pasted chords, a lesson link field, and one drop area with a file button. Files are told apart by extension: `.zip` opens a pack; `.mp3 .m4a .wav` is a recording; anything else is tried as a tab. A `.m4p` gets `This track is locked to its store's app. Use an unprotected MP3 or M4A.` A failed file leaves the draft unchanged and says why in plain words.
- [ ] **Step 3: Check the draft.** Title, artist, key, tempo with a **Tap** button, capo, and tuning (the named list plus six notes of your own). Sections: name, kind, difficulty (labeled `estimate` until changed), notes, lesson with start and end, and **Same as...** to merge two sections. Play order: add, remove, move, change chords and words, choose which time to practice. Learning order: move up and down, and **Easiest first** to reset. Every control works from the keyboard.
- [ ] **Step 4: Timing, sound and export.** Bars per part, labeled `We assume two bars for each line. Change it if that's wrong.` Amp slot 1 to 4, preset and settings. **Export pack** downloads the zip; while anything is missing the button is off and the side panel lists it.
- [ ] **Step 5: Check in a real browser** against the built site, with made-up words: paste, pick a tuning, export, then add the zip on the iPad test page's Block B. Reload halfway and confirm nothing is lost. Reopen the zip, rename a section, export, and confirm the ids are the same. Expected: no console errors, no failed requests, and no request to another site.
- [ ] **Step 6:** Run all checks and commit: `feat: make a chords-only song pack`.

### Task 9: Screens: tab and recording

**Files:**
- Create: `src/tab/TabView.tsx`, `src/maker/TabParts.tsx`, `src/maker/MarkRecording.tsx`
- Modify: `src/maker/Maker.tsx`, `src/maker/AddMaterial.tsx`

**Interfaces:**
- Produces: `TabView({ score, trackIndex, onBarClick }: { score: alphaTab.model.Score; trackIndex: number; onBarClick?(bar: number): void })`, reusable by Plan 3.

- [ ] **Step 1: Tab parts.** Choose the guitar track when there are several; the first guitar is preselected. Clicking a bar starts a part there and asks for its name; clicking a named one lets the owner rename or remove it. Renaming uses `renameSection`. Adding or removing a start edits `markersOf(draft)`, then `readTab` and `addMaterial`, so ids, typed details and bar marks survive.
- [ ] **Step 2: Mark the recording.** Play, pause, back 5 seconds, 75% speed. With a tab: a `next bar to mark` number that moves on by 4 after each mark, starting at 1. Without a tab: the next part's name. The **M** key or a button marks, but M types normally inside a text field. Undo, and a list where a mark can be nudged by 50 ms or removed. While playing, show the current bar and part from `heardBarAt`, so a bad mark is easy to see.
- [ ] **Step 3:** A recording the browser can't play is refused with `This browser can't play that file. Use an MP3 or M4A.`
- [ ] **Step 4: Check in a real browser** against the built site with a made-up tab with a repeat and a made-up recording: name three parts, mark bars, export, then open the pack in the test page's Blocks B and C. Expected: at 60% speed the cursor changes bars within 100 ms of the recording's true bar times; the pack reopens in the maker with the same marks; also works with the server stopped.
- [ ] **Step 5:** Run all checks and commit: `feat: make packs from a tab and recording`.

### Task 10: Real songs

- [ ] **Step 1:** Final whole-branch review and fixes, then ask the owner to approve the merge. Watch the checks and the live site.
- [ ] **Step 2: Stop.** Ask the owner to make two packs on their computer, one chords-only and one with a tab and recording, timing each, and open both on the iPad. Targets: about 5 and 15 minutes.
- [ ] **Step 3:** Record the times and anything that got in the way in `docs/pack-maker-test.md`, song names only. Fix what blocked them. Plan 3, the practice app, is written next.
