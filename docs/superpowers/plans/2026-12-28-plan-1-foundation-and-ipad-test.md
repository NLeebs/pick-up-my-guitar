# Plan 1: Foundation and iPad Test Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Song packs can be written, read and stored in the browser, and a deployed test page proves (or disproves) on the owner's iPad that real recordings can be slowed, looped and kept offline.

**Architecture:** A static React app with no server. Pack format and storage are plain TypeScript modules with no React imports. The iPad test page is throwaway code in `src/spike/` that uses those real modules.

**Tech Stack:** React, TypeScript, Vite, vite-plugin-pwa, alphaTab, zod, fflate, idb, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-28-song-packs-and-practice-design.md`

> **Changed 2026-12-28 by the owner: Vercel hosts the site, not GitHub Pages.** The site lives at `/`, so the base path
> `/pick-up-my-guitar/` below no longer applies. `vercel.json` replaces `deploy.yml` and runs the same checks. Task 6
> steps 3, 5 and 6 become: connect the repo to the owner's personal Vercel account, then verify the preview link. The
> iPad test can run on that link before merging to `main`.

## Where this fits

The spec is built in four plans. Each later plan is written after the one before it is done, because the iPad test can change them.

1. **Foundation and iPad test** (this plan)
2. **Pack maker**, before the practice app because practice needs real packs
3. **Practice app:** Today, section practice, I forgot a part, play-along, library, backup. Mockups go to the owner first.
4. **Public demo and first week of real use**

## Global Constraints

- Node 24. Exact versions, no ranges: react and react-dom 19.3.1, typescript 7.1.2, vite 8.4.6, @vitejs/plugin-react 6.4.0, vitest 5.1.2, vite-plugin-pwa 2.0.0, workbox-build and workbox-window 7.4.1, @coderline/alphatab and @coderline/alphatab-vite 1.10.0, zod 4.6.7, fflate 0.8.4, idb 8.0.4, fake-indexeddb 6.2.9, @types/react 19.3.4, @types/react-dom 19.3.0.
- "The public repo and site contain code and demo content only." No copyrighted lyrics, tabs, recordings or packs, including in tests; tests build small made-up content in code.
- No file is ever uploaded to a server. No analytics.
- alphaTab's logo stays visible.
- Site base path: `/pick-up-my-guitar/`.
- Work on branch `plan-1-foundation`. Commit as `77290887+NLeebs@users.noreply.github.com`. Merge to `main` only with the owner's OK.
- Work inside `Documents/Projects/pick-up-my-guitar`; nothing goes in any other repository.

## Review Focus

1. A pack re-zipped on a Mac or iPad has everything inside one folder, plus `__MACOSX` files: it still opens. (Task 3)
2. A file that isn't a pack, or is cut short, is picked: a plain message, and nothing stored changes. (Tasks 3, 4)
3. The iPad runs out of storage partway through saving: the existing song survives whole, and the message says storage is full. (Task 4)
4. A tab or recording with a capital or unusual name (`Dammit (Live).GP5`) goes in: it comes back out byte for byte. (Task 3)
5. Someone commits a tab with an uppercase extension, or in a subfolder: it is stopped before leaving the computer. (Task 1)

## File Structure

| File | Responsibility |
|---|---|
| `scripts/check-content.mjs` | Refuses copyrighted file types in git |
| `.githooks/pre-commit`, `.github/workflows/ci.yml` | Run that check locally and in CI |
| `src/pack/schema.ts` | The shape and rules of `song.json` |
| `src/pack/packFile.ts` | Pack to and from zip bytes |
| `src/storage/songStore.ts` | Songs in IndexedDB |
| `src/storage/persistence.ts` | Asking the browser to keep the data |
| `src/App.tsx`, `src/main.tsx` | Placeholder home, and the `#/ipad-test` route |
| `src/spike/IpadTest.tsx` | Throwaway test page |
| `.github/workflows/deploy.yml` | Publishes `main` to GitHub Pages |
| `docs/ipad-test.md` | Test steps, results and decision |

---

### Task 1: Project scaffold and content safeguards

**Files:**
- Create: `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.tsx`, `src/App.tsx`, `scripts/check-content.mjs`, `scripts/check-content.test.mjs`, `.githooks/pre-commit`, `.gitignore`, `.gitattributes`, `.github/workflows/ci.yml`, `README.md`

**Interfaces:**
- Produces: `findForbidden(paths: string[]): string[]`; npm scripts `dev`, `build`, `preview`, `test`, `typecheck`, `check-content`, `prepare`.

- [ ] **Step 1: Scaffold.** Strict TypeScript, `base: '/pick-up-my-guitar/'`, React and `alphaTab()` (from `@coderline/alphatab-vite`) plugins, and Vitest in the `node` environment covering `src/**/*.test.ts` and `scripts/**/*.test.mjs`. `App` shows the heading "Pick Up My Guitar". Scripts: `typecheck` = `tsc --noEmit`, `check-content` = `node scripts/check-content.mjs`, `prepare` = `git config core.hooksPath .githooks`. `.gitattributes`: `* text=auto eol=lf`.

- [ ] **Step 2: Write the failing test** in `scripts/check-content.test.mjs`

```js
test('refuses packs, tabs, chord files and audio anywhere, in any letter case', () => {
  const bad = ['dammit.gp5', 'notes/Solo.GPX', 'a.gp', 'b.gp3', 'c.gp4', 'd.musicxml', 'e.mxl', 'f.capx', 'g.tef',
    'h.alphatex', 'i.mp3', 'j.M4A', 'k.wav', 'l.flac', 'm.aac', 'n.ogg', 'o.aiff', 'p.zip', 'q.cho', 'r.chopro',
    's.chordpro', 't.xml', 'u.mid', 'x/song.json'];
  expect(findForbidden(bad)).toEqual(bad);
});
test('allows code and the demo folder', () => {
  expect(findForbidden(['src/App.tsx', 'package.json', 'public/demo/blues.zip'])).toEqual([]);
});
test('a folder that only looks like the demo folder is refused', () => {
  expect(findForbidden(['src/public/demo/x.gp'])).toEqual(['src/public/demo/x.gp']);
});
```

- [ ] **Step 3:** Run `npm test`. Expected: FAIL, `findForbidden` not found.
- [ ] **Step 4: Implement** `findForbidden`. Run directly, the script checks `git ls-files -z` (which includes staged files), prints each refused path with "Keep songs out of the public repo", and exits 1 if there are any.
- [ ] **Step 5:** Run `npm test`. Expected: PASS.
- [ ] **Step 6: Add the guards.** The `pre-commit` hook (committed as executable) runs the script. `.gitignore` lists the same file types with `!public/demo/**`, plus `node_modules`, `dist`, `public/font` and `public/soundfont`. `ci.yml` runs on pull requests and on pushes to `main`: `npm ci`, `check-content`, `typecheck`, `test`, `build`, using `actions/checkout@v7` and `actions/setup-node@v7`.
- [ ] **Step 7: Prove the hook works.** Run `touch x.GP5 && git add -f x.GP5 && git commit -m test`. Expected: refused, naming `x.GP5`. Then `git rm --cached x.GP5 && rm x.GP5`.
- [ ] **Step 8:** Write `README.md`: what the app is for, how to run it, and the rule that songs never go in the repo. Run `npm run typecheck && npm run build`. Expected: both succeed.
- [ ] **Step 9:** Commit: `feat: project scaffold with content safeguards`

### Task 2: The song format

**Files:**
- Create: `src/pack/schema.ts`
- Test: `src/pack/schema.test.ts`, `src/pack/testSong.ts`

**Interfaces:**
- Produces: `SCHEMA_VERSION = 1`; types `Song`, `Section`, `Occurrence`, `SyncPoint`; `parseSong(input: unknown): { ok: true; song: Song } | { ok: false; reason: 'newer-version' | 'invalid'; detail: string }`; and `testSong(overrides?: Partial<Song>): Song`, the smallest valid song, made up.

- [ ] **Step 1: Define the shape** as a zod schema with these exact fields. "or null" fields are required keys.

| Object | Fields |
|---|---|
| `Song` | `schemaVersion: 1`, `id: string` (UUID), `title: string` (not blank), `artist`, `key: string or null`, `tempo: number or null` (20 to 400), `capo: number` (0 to 12), `tuning: { name: string; strings: string[6] }` (low to high, like `"E2"`, `"Eb2"`), `amp: { slot: 1-4 or null; preset: string or null; settings: string or null } or null`, `chordShapes: { name; frets: (number or null)[6]; baseFret: number }[]`, `sections: Section[]`, `playOrder: Occurrence[]`, `learningOrder: string[]`, `syncPoints: SyncPoint[]`, `files: { tab: string or null; trackIndex: number; recording: string or null }` |
| `Section` | `id`, `name`, `kind: 'chords' or 'riff' or 'solo'`, `difficulty: 1-5`, `notes: string or null`, `lesson: { videoId; startSec; endSec: number or null } or null`, `practiceOccurrence: number or null` (index in `playOrder`; null means the first) |
| `Occurrence` | `sectionId`, `bars: { start; end } or null` (0-based, end included), `recording: { startMs; endMs } or null`, `chordPro: string or null`, `lengthBars: number or null` |
| `SyncPoint` | `barIndex`, `barPosition` (0 to 1), `barOccurence`, `millisecondOffset` (alphaTab's own names, including its spelling) |

- [ ] **Step 2: Write the failing tests.** `testSong()` has a title, standard tuning, and one section whose occurrence has `chordPro: "[C]la [F]la [G]la"`; everything optional is null or empty.

```ts
test('the minimum useful song is valid', () => expect(parseSong(testSong()).ok).toBe(true));
test('a lesson link alone is enough content', ...);            // chordPro null, lesson set -> ok
test('a song where no section has content is invalid', ...);   // no chordPro, lesson, bars or recording
test('schemaVersion 2 reports newer-version', () =>
  expect(parseSong({ ...testSong(), schemaVersion: 2 })).toMatchObject({ ok: false, reason: 'newer-version' }));
test.each([
  ['blank title', { title: '  ' }],
  ['five strings', { tuning: { name: 'Odd', strings: ['E2', 'A2', 'D3', 'G3', 'B3'] } }],
  ['play order naming a missing section', { playOrder: [{ ...testSong().playOrder[0], sectionId: 'nope' }] }],
  ['learning order missing a section', { learningOrder: [] }],
  ['duplicate section ids', { sections: [testSong().sections[0], testSong().sections[0]] }],
  ['bars without a tab file', { playOrder: [{ ...testSong().playOrder[0], bars: { start: 0, end: 1 } }] }],
])('%s is invalid', (_name, change) =>
  expect(parseSong(testSong(change as Partial<Song>))).toMatchObject({ ok: false, reason: 'invalid' }));
```

Also invalid, one test each: an end before its start (bars, recording, lesson); a recording range without a recording file; sync points without both files; a `practiceOccurrence` pointing at a different section.

- [ ] **Step 3:** Run `npm test -- schema`. Expected: FAIL.
- [ ] **Step 4: Implement** `parseSong`. Check the version first, so a newer file is never reported as damaged. `detail` names the first bad field in plain words.
- [ ] **Step 5:** Run `npm test -- schema`. Expected: PASS.
- [ ] **Step 6:** Commit: `feat: song format and its rules`

### Task 3: Reading and writing pack files

**Files:**
- Create: `src/pack/packFile.ts`
- Test: `src/pack/packFile.test.ts`

**Interfaces:**
- Consumes: `Song`, `parseSong`, `testSong`.
- Produces: `interface Pack { song: Song; tab: Uint8Array | null; recording: Uint8Array | null }`; `writePack(pack: Pack): Uint8Array`; `readPack(bytes: Uint8Array): PackResult`, where `PackResult = { ok: true; pack: Pack } | { ok: false; message: string }`; `MESSAGES`.

`song.files.tab` and `song.files.recording` hold the names inside the zip: `tab.<ext>` and `recording.<ext>`, lowercase extension from the original name. Exact messages:

```ts
export const MESSAGES = {
  notAPack: "This file isn't a song pack, or it's damaged. Nothing was changed.",
  newer: 'This pack was made with a newer version of the app. Refresh the app and try again.',
  missingFile: 'This pack is missing its tab or recording. Export it again from the pack maker.',
  tooLarge: 'This pack is larger than 100 MB, which is too big to open.',
} as const;
```

- [ ] **Step 1: Write the failing tests**

```ts
test('a pack with a tab and recording comes back byte for byte', ...);  // files 'tab.gp5', 'recording.m4a'; toEqual
test('a chords-only pack comes back with null files', ...);
test('opens a pack re-zipped inside a folder, with __MACOSX files', ...); // 'La La/song.json', '__MACOSX/La La/._song.json'
test('random bytes and a cut-short pack give notAPack', ...);            // both cases, message === MESSAGES.notAPack
test('a zip without song.json, or with broken JSON, gives notAPack', ...);
test('schemaVersion 2 gives newer', ...);
test('a named tab that is absent gives missingFile', ...);
test('contents over 100 MB are refused before unpacking', ...);          // zip of 101 MB of zeros -> tooLarge
```

Add `packedName(kind: 'tab' | 'recording', originalName: string): string` and test `packedName('tab', 'Dammit (Live).GP5') === 'tab.gp5'`.

- [ ] **Step 2:** Run `npm test -- packFile`. Expected: FAIL.
- [ ] **Step 3: Implement** with fflate's `zipSync` and `unzipSync`. Use the `filter` callback's `originalSize` to total sizes before unpacking. Find `song.json` at the root or inside exactly one top-level folder, ignoring `__MACOSX`, and read only the files it names. Store the recording uncompressed (`level: 0`). `readPack` never throws.
- [ ] **Step 4:** Run `npm test -- packFile`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: read and write song packs`

### Task 4: Keeping songs on the device

**Files:**
- Create: `src/storage/songStore.ts`, `src/storage/persistence.ts`
- Test: `src/storage/songStore.test.ts`

**Interfaces:**
- Consumes: `Pack`, `Song`, `testSong`.
- Produces: `openSongStore(name?: string): Promise<SongStore>`, where `SongStore` has:
  - `save(pack: Pack, options?: { replace?: boolean }): Promise<'saved' | 'exists' | 'storage-full'>`
  - `list(): Promise<{ id: string; title: string; artist: string | null; tuningName: string }[]>`, by title
  - `get(id: string): Promise<Pack | null>`, `remove(id: string): Promise<void>`, `close(): void`
- Produces: `requestPersistence(): Promise<'kept' | 'not-promised' | 'unsupported'>`

- [ ] **Step 1: Write the failing tests**, importing `fake-indexeddb/auto`

```ts
test('a saved pack is still there after closing and reopening', ...);   // tab and recording bytes toEqual
test('saving the same id again returns exists and changes nothing', ...);
test('replace: true swaps the song and its files', ...);                // new pack has no recording -> null after
test('list is sorted by title, ignoring case', ...);                    // 'banana', 'Apple' -> Apple, banana
test('running out of space keeps the old song whole', ...);
// spy IDBObjectStore.prototype.put so writes to 'files' throw a QuotaExceededError DOMException;
// save(replace) -> 'storage-full'; restore the spy; get() equals the original pack
```

- [ ] **Step 2:** Run `npm test -- songStore`. Expected: FAIL.
- [ ] **Step 3: Implement** with idb. Database `pick-up-my-guitar`, version 1, stores `songs` (key `id`) and `files` (key song id, value `{ tab, recording }` as `ArrayBuffer` or null), so `list` never loads audio. `save` does the existence check and both writes in one transaction, and aborts it on any error. A quota error on a write or on commit becomes `'storage-full'`; other errors are rethrown. `requestPersistence` calls `navigator.storage.persist()`.
- [ ] **Step 4:** Run `npm test`. Expected: all PASS.
- [ ] **Step 5:** Commit: `feat: keep songs on the device`

### Task 5: The iPad test page (throwaway)

**Files:**
- Create: `src/spike/IpadTest.tsx`, `docs/ipad-test.md`
- Modify: `src/App.tsx` (show the page when the address ends in `#/ipad-test`)

**Interfaces:**
- Consumes: `writePack`, `readPack`, `packedName`, `openSongStore`, `requestPersistence`.
- Produces: nothing later plans may import. The first line of the file is `// Throwaway: delete after docs/ipad-test.md is decided.`

No automated tests: this is a spike. It needs four blocks, with controls big enough to tap.

- [ ] **Step 1: Block A, "Make a test pack".** Pick a tab and a recording. A plain `<audio controls>` plays the recording. A bar number box (starting at 1) and a **Mark bar** button add a sync point at `audio.currentTime` and move the number on by 4. **Save to this device** builds a one-section pack covering all bars and stores it (`replace: true`). **Download pack** offers the zip.
- [ ] **Step 2: Block B, "Saved songs".** List stored songs with **Open**, plus **Add song** (a file picker for `.zip`, through `readPack`, showing its message on failure). Show the `requestPersistence()` result.
- [ ] **Step 3: Block C, "Practice".** For the opened song, load the tab with `ScoreLoader.loadScoreFromBytes`, set `score.backingTrack.rawAudioFile`, call `applyFlatSyncPoints`, then `api.renderScore`. Settings: `playerMode: PlayerMode.EnabledBackingTrackWithSynthesizer`, `core.fontDirectory` and `player.soundFont` (`soundfont/default.sf3`) prefixed with `import.meta.env.BASE_URL`. Controls: play and pause; speed 50, 60, 80 and 100% (`api.playbackSpeed`); loop from bar X to Y (`playbackRange`, `isLooping`); metronome on or off; a switch between recording and tab sound. Show `api.error` messages on the page. Set `navigator.audioSession.type = 'playback'` where it exists, so the silent switch doesn't mute the tab sound.
- [ ] **Step 4: Block D, "Plain player".** The same recording in an `<audio>` element with `preservesPitch = true`, the same speeds, and a loop between two times. This is the fallback being compared.
- [ ] **Step 5: Write `docs/ipad-test.md`** with this table, an empty Result column, and a place for the iPad model and iPadOS version:

| # | Do this | Pass means | If it fails |
|---|---|---|---|
| 1 | Block C, recording, 60% | Same pitch as full speed, and clear enough to learn from | Use the plain player (Block D) |
| 2 | Loop 4 bars, 10 times, at 60% | The gap doesn't throw off your playing | Loop tab sound; keep recordings for play-along |
| 3 | Play a minute at 60% | The cursor stays with the music | Use the plain player with our own section markers |
| 4 | Add to Home Screen, save a song, close the app, turn on airplane mode, reopen; repeat the next day | The song opens and plays both times | Stop; owner chooses between re-importing and a native wrapper |
| 5 | Turn on the metronome with the recording | Clicks land on the beat | Metronome with tab sound only |

- [ ] **Step 6: Check on the computer.** Run `npm run dev`, open `http://localhost:5173/pick-up-my-guitar/#/ipad-test`, and use a made-up two-bar MusicXML file and a generated tone, both kept outside the repo. Expected: the tab draws, all speeds work, a reload keeps the song, and the console shows no errors.
- [ ] **Step 7:** Commit: `feat: iPad test page`

### Task 6: Offline use and publishing

**Files:**
- Modify: `vite.config.ts`, `index.html`, `README.md`
- Create: `.github/workflows/deploy.yml`, `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/icons/apple-touch-icon.png` (original artwork: a simple pick shape)

- [ ] **Step 1: Make it installable** with `VitePWA`: `registerType: 'autoUpdate'`, name "Pick Up My Guitar", short name "Pick Up", `display: 'standalone'`, `start_url` and `scope` equal to the base path. Precache `**/*.{js,mjs,css,html,png,woff2,sf3}`, ignoring `soundfont/sonivox*`, with `maximumFileSizeToCacheInBytes: 10 * 1024 * 1024` because `default.sf3` is about 4.3 MB and the default limit would skip it.
- [ ] **Step 2: Verify offline.** Run `npm run build && npm run preview`, load the test page, stop the server, and reload. Expected: the page opens, a saved song draws, and tab sound plays.
- [ ] **Step 3: Write `deploy.yml`.** On pushes to `main`: the same checks as CI, then `actions/configure-pages@v6`, `actions/upload-pages-artifact@v5` with `dist`, and `actions/deploy-pages@v5`. Permissions: `contents: read`, `pages: write`, `id-token: write`.
- [ ] **Step 4:** Commit: `feat: offline use and publishing`. Push the branch. Expected: CI is green on its pull request.
- [ ] **Step 5: Owner:** in the repo's Settings, under Pages, set Source to **GitHub Actions**, then OK the merge to `main`.
- [ ] **Step 6: Verify the site.** Open `https://nleebs.github.io/pick-up-my-guitar/#/ipad-test`. Expected: it loads with no failed requests, and the tab font draws.

### Task 7: Run the test and decide

**Files:**
- Modify: `docs/ipad-test.md`, and the spec's "Prove this first" section if a fallback is chosen

- [ ] **Step 1: Owner:** with one bought recording and a matching tab (Dammit suggested), run the five checks on the iPad and report what happened.
- [ ] **Step 2:** Record the results, the iPad model and the iPadOS version. Name the song but attach no files. Write a one-line decision for each check.
- [ ] **Step 3:** If a check failed, update the spec with the fallback. If check 4 failed, stop and ask the owner.
- [ ] **Step 4:** Commit: `docs: iPad test results`. Plan 2 is written next, using these decisions. The spike page stays until Plan 3's practice screen replaces it.
