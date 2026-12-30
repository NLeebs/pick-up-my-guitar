# Plan 4: Demo and First Week Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A visitor can try the app in one tap without an account or a song of their own, and the owner practices from it for a week with five real songs.

**Architecture:** The demo is one original song written as typed code in `src/demo/`, turned into an ordinary pack, and saved through the same storage as any other song. A small module knows the demo's id, so its history stays out of the owner's backups and disappears with it. The home screen suggestion is a plain rule plus one small component.

**Tech Stack:** As Plans 1 to 3. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-28-song-packs-and-practice-design.md`, mainly "Demo for visitors", "Data and safety" and "First real use".

## Where this fits

Plan 4 of 4. The practice app is live and passed the owner's iPad test (`docs/practice-checklist.md`). When this plan is done, so is version 1.

The owner can make packs and start the week at any time. Only the demo and home screen work (Tasks 1 to 8) needs building.

## Where we stopped (2026-12-30)

Tasks 1 to 7, Task 8 Step 1 and Task 9 Step 1 are done and pushed on `plan-4-demo-and-first-week`. The mockup is approved,
the review is finished and its fix is in. At the last code change, `04687a4`, 727 unit tests and 90 browser tests passed.
Nothing from Plan 4 is on `main` or the live site.

**To pick it up again:**

1. The owner does Task 8 Step 2 on an iPad, using the
   [preview](https://vercel.com/nleebs-projects/pick-up-my-guitar/CyndMETeRw4oKSPVc5RyDJzLSn8L) (sign in to Vercel, then
   **Visit**): the home screen card's steps match the Share menu; the shuffle and solo sound right; the words are fine to
   publish; **Remove the demo** works. On the live site in Safari: songs from the home screen app don't show there.
2. Fix what they find, then ask before merging to `main` (Task 8 Step 3).
3. The owner sets Vercel's Node.js Version to 24.x, to match `package.json`.
4. The first week (Task 9 Steps 2 to 4) can start at any time on the live app, in `docs/first-week.md`.

**Small things the review found, left for the owner to decide:**

- If the app closes in the moment between saving the demo and choosing it as the focus song, Today shows three items, not
  four. No test covers a demo cut off partway.
- **Not now** also hides the "back up first" version of the home screen card for 14 days.
- The song title at the top of the tab is cut off on a phone.
- The taller tab for phones also applies to an iPad in a narrow Split View.

## Decisions for the owner to check

1. **The blues ships alone, without La Bamba.** The spec says La Bamba's copyright status "must be confirmed before publishing; if it can't be, the blues ships alone." It is a traditional song with no known author, and an 1844 magazine article already describes it being danced in Veracruz ([album notes, Smithsonian Folkways](https://folkways-media.si.edu/docs/folkways/artwork/SFW40505.pdf)). But no dated printing of today's tune or words was found, so it isn't confirmed. The owner still makes a private La Bamba pack.
2. **The demo has no recording.** It plays the tab's own sound, so nothing has to be recorded or licensed.
3. **The demo starts partway through learning,** with made-up progress, so Today has something to show. The app says so.
4. **Try the demo appears only when there are no songs.** The owner never sees it.
5. **"A week" means seven days in a row, with practice on at least five.**
6. **Four small leftovers from Plan 3 are fixed here** (Task 6). Two are left unless they get in the way during the week: Tab and Chords pausing the music, and lowercase chords read as words in the pack maker.

## Global Constraints

- Node 24, and the exact versions already pinned. No new dependencies.
- "The public repo and site contain code and demo content only." The demo's tune, words and tab are written for this app. Nothing is copied or adapted from another song.
- No request to another site, no analytics. The demo works offline once the site has been opened.
- Copy says "iPad" as the rest of the app does. Touch targets are at least 48 px.
- Colors and components are the approved ones from Plan 3. Mockups go to the owner before screens are built (Task 1).
- Rules take `today` as an argument and never read the clock.
- Song names only in `docs/`: no tabs, lyrics, recordings or packs of the owner's songs.
- Browser checks clear the old service worker first.
- Work on branch `plan-4-demo-and-first-week`. Commit as `77290887+NLeebs@users.noreply.github.com`. Push over HTTPS; don't use `gh` or SSH. Merge to `main` only with the owner's OK.

## Review Focus

1. A visitor who tried the demo adds a real song: that song becomes the focus song, not the demo. (Task 3)
2. **Try the demo** is tapped twice, or the app closes while it is being added: there is one demo, and Today still opens. (Task 3)
3. A backup is made while the demo is on the iPad: the file holds nothing about the demo, and practicing only the demo never brings up the two-week backup reminder. (Task 3)
4. Someone adds songs in Safari and then adds the app to the home screen: they are told beforehand that songs don't move across. (Task 5)
5. A visitor opens the link on a phone: Today and the demo can be read and tapped with no sideways scrolling, though the layout is made for an iPad. (Task 4)

## File Structure

| File | Responsibility |
|---|---|
| `src/demo/blues.ts` | The demo song: tab text, words, chords and sections |
| `src/demo/demo.ts` | The demo's id, its starting progress, and `isDemo` |
| `src/app/DemoCard.tsx` | **Try the demo**, and the note with **Remove the demo** |
| `src/app/homeScreen.ts` | When to suggest the home screen |
| `src/app/HomeScreenTip.tsx` | The suggestion and its steps |
| `e2e/demo.spec.ts` | Browser tests for all of these |
| `docs/first-week.md` | The owner's songs and daily log |

---

### Task 1: Mockup for the owner

**Files:** none in the repo.

- [x] **Step 1:** Make an HTML mockup in the approved colors, at 1180 × 820 and 390 × 844: Today with no songs (now with **Try the demo**), Today with the demo and its note, and the home screen suggestion on Today with no songs and with songs.
- [x] **Step 2:** Send it to the owner. Tasks 2 and 3 don't depend on it. **Do not start Task 4 without approval.** Record requested changes under this task.

### Task 2: Write the demo song

**Files:**
- Create: `src/demo/blues.ts`, `src/demo/blues.test.ts`

**Interfaces:**
- Consumes: `Pack`, `readPack`, `writePack`, `loadTab` (`src/maker/files.ts`), `materialOf`.
- Produces: `DEMO_ID: string` (a fixed UUID, never changed later) and `bluesPack(): Pack`, whose tab is alphaTex text in UTF-8 under the name `tab.alphatex`.

The song, "Kitchen Light Blues", artist "Pick Up My Guitar": key A, Standard tuning, no capo, tempo 96, 4/4, shuffle feel (`\tf triplet-8th`). Twenty-four bars: a sung chorus, then a solo over the same changes. A web search on 2026-12-30 found no song with this title.

| Section | id | Kind | Difficulty | Bars (from 1) | Chords |
|---|---|---|---|---|---|
| Shuffle in A | `shuffle` | riff | 1 | 1–4 | A7 |
| Move to D | `move` | riff | 2 | 5–8 | D7, D7, A7, A7 |
| Turnaround | `turnaround` | riff | 3 | 9–12 | E7, D7, A7, E7 |
| Solo, part 1 | `solo-1` | solo | 3 | 13–18 | A7 ×4, D7 ×2 |
| Solo, part 2 | `solo-2` | solo | 4 | 19–24 | A7, A7, E7, D7, A7, A7 |

Learning order is the table's order. The first three sections have original words, a line sung, repeated and answered. The solo's parts have chords without words. The amp says `Clean, with a little drive` and names no slot. Two sections have a short practice note.

- [x] **Step 1: Failing tests.**
  - `readPack(writePack(bluesPack()))` is `ok` and gives an equal song and tab.
  - `loadTab` reads the tab: 24 bars, one guitar track, no repeats, tempo equal to the song's, Standard tuning.
  - Every bar holds exactly four beats of music, and every fret is between 0 and 12.
  - The play order covers bars 0 to 23 with no gap or overlap, in the table's order.
  - In the solo, every note is one of A, C, C♯, D, E♭, E, F♯, G. In the first twelve bars, the lowest note of each bar's first beat is the root of that bar's chord.
  - Every chord in the words has a shape from `shapeFor`, and `materialOf` offers `tab` and then `chords` for every section.
- [x] **Step 2:** Run `npm test`. Expected: the new tests fail, module missing.
- [x] **Step 3:** Write the song. The rhythm part is a two-string shuffle on the root. The solo stays within frets 5 to 10, leaves rests, and ends on A.
- [x] **Step 4:** Run `npm test`, `npm run typecheck` and `npm run check-content`. Expected: pass.
- [x] **Step 5:** Play it in the app in Chromium: the tab draws without overlaps, loops cleanly, and sounds like a blues shuffle at 60% and 100%. Commit: `feat: an original blues for the demo`.

### Task 3: Adding and removing the demo

**Files:**
- Create: `src/demo/demo.ts`, `src/demo/demo.test.ts`
- Modify: `src/storage/practiceStore.ts`, `src/storage/songStore.ts`, `src/storage/backup.ts` and their tests; `src/app/useSongs.tsx`, `src/app/SongPage.tsx`, `src/app/SectionPractice.tsx`, `src/app/PlayAlong.tsx`

**Interfaces:**
- Consumes: Task 2.
- Produces:

```ts
isDemo(songId: string): boolean                 // demo.ts. Imports only the id, so the song itself loads when needed
demoRecord(today: string): SongRecord
focusAfterAdding(songId: string, focusSongId: string | null, songs: Pick<Song, 'id'>[]): string   // practiceStore.ts
SongStore.forget(id: string): Promise<void>     // the song, its files, its record, and its place as focus song
AppData.addDemo(): Promise<boolean>             // false when it couldn't be saved; the reason shows at the top
AppData.removeDemo(): Promise<void>
```

- [x] **Step 1: Failing tests.**
  - `demoRecord('2026-12-30')`: `shuffle` solid and due that day; `move` rusty at 70%; `turnaround` learning at 75%; `solo-1` learning at 60%; `solo-2` new. No day in it is after `today`. `buildQueue` for 20 minutes gives four different sections, with `shuffle` first.
  - `focusAfterAdding`: keeps a focus song that is on the iPad; replaces one that is missing, null or the demo; adding the demo doesn't replace a real one.
  - `forget` removes the song, files and record in one transaction, and clears it as focus song. Another song's data is unchanged.
  - `writeBackup` leaves out the demo's record, and writes `focusSongId: null` when the demo is the focus.
- [x] **Step 2:** Run them. Expected: fail.
- [x] **Step 3: Implement.** `addDemo` loads `src/demo/blues.ts` when called. It writes the record before the song, so a demo that was cut off is only a record for a song that isn't there, and trying again puts it right. A second call replaces the first. `AskPlayed` uses `focusAfterAdding`. Rating the demo or playing it through doesn't set `firstUsed`. **Remove** on the demo's song page calls `removeDemo` and asks `Remove the demo? Its practice history goes too.`
- [x] **Step 4:** Run `npm test` and `npm run typecheck`. Expected: pass. Commit: `feat: add and remove the demo without touching real history`.

### Task 4: Demo screens

**Needs:** the owner's approval of Task 1.

**Files:**
- Create: `src/app/DemoCard.tsx`, `e2e/demo.spec.ts`
- Modify: `src/app/Today.tsx`, `src/app/Library.tsx`, `src/app/app.css`

**Interfaces:**
- Consumes: `addDemo`, `removeDemo`, `isDemo`.
- Produces: `TryDemo()`, shown on Today and Songs when there are no songs; `DemoNote()`, shown on Today while the demo is on the iPad.

- [x] **Step 1: Failing browser tests** in `e2e/demo.spec.ts`:
  - With no songs, Today explains the app in one sentence and offers **Try the demo**. One tap later Today shows a session, with no "Have you played this before?". The demo is still there after a reload.
  - A fast double tap adds one song.
  - **Start**, **I'm in tune**, and the first section's tab is on screen and can be played (`needsSound`).
  - **Just play a song** with the demo shows its words and chords.
  - Adding a real song makes it the focus song. **Remove the demo** then leaves only that song, with its history unchanged.
  - At 390 × 844, Today with no songs, Today with the demo, and the demo's first section are no wider than the screen.
- [x] **Step 2:** Run `npm run build` and `npm run test:browser -- e2e/demo.spec.ts`. Expected: fail, no such button.
- [x] **Step 3: Implement.** Copy:
  - Today with no songs: `Keeps the tab, chords, tuning and sound for each song together, and says what to practice today.`
  - Button: `Try the demo`. Under it: `An original 12-bar blues. No account, and nothing leaves this device.`
  - Note: `This is the demo. It starts partway through learning, so there is something to practice.` with **Remove the demo**.
- [x] **Step 4:** Run every check, unit and browser. Expected: pass. Look at each screen at 1180 × 820, 820 × 1180 and 390 × 844. Commit: `feat: try the demo in one tap`.

### Task 5: Suggesting the home screen

**Needs:** the owner's approval of Task 1.

A web app on the home screen keeps its own storage, apart from Safari's, and is kept from [Safari's seven-day cleanup](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/). Songs added in Safari [don't move across](https://firt.dev/notes/pwa-ios/), so the suggestion must come before the first song.

**Files:**
- Create: `src/app/homeScreen.ts`, `src/app/homeScreen.test.ts`, `src/app/HomeScreenTip.tsx`
- Modify: `src/storage/practiceStore.ts` (`Settings` gains `homeScreenTipHidden: string | null`, not in backups), `src/app/Today.tsx`, `e2e/demo.spec.ts`

**Interfaces:**
- Produces:

```ts
/** iPads say they are Macs, but Macs have no touch screen. */
isAppleTouch(device: { platform: string; maxTouchPoints: number }): boolean
homeScreenTip(input: { appleTouch: boolean; standalone: boolean; ownSongs: number; hasDemo: boolean; hiddenOn: string | null; today: string }):
  'before-songs' | 'with-songs' | null
```

- [x] **Step 1: Failing tests.**
  - `isAppleTouch`: `MacIntel` with 5 touch points, `iPad` and `iPhone` are; `MacIntel` with 0, `Win32` with 10 and `Linux armv8l` with 5 are not.
  - `homeScreenTip` is `null` when opened from the home screen, on other devices, with only the demo, and for 14 days after **Not now**. Otherwise it is `before-songs` with no songs of one's own and `with-songs` with some.
  - Settings saved before this version read `homeScreenTipHidden` as `null`.
- [x] **Step 2:** Run them. Expected: fail, module missing.
- [x] **Step 3: Implement.** Opened from the home screen means `matchMedia('(display-mode: standalone)')`. Copy, with a **Not now** button:
  - Both: `Add this app to your home screen. Safari can clear songs from a site you haven't used for a week.` Steps: `1. Tap Share.` `2. Tap Add to Home Screen, and leave Open as Web App on.` `3. Open the app from its new icon.`
  - `before-songs` adds: `Do this before adding songs. Songs added here won't be there.`
  - `with-songs` adds: `Your songs won't move across. Back up first, then add your song packs again there and restore the backup.` with a link to Backup.
- [x] **Step 4:** Browser tests, with a made-up iPad `platform` and touch points: the tip shows on Today with no songs, **Not now** hides it after a reload, and it isn't shown on a computer. Run every check. Expected: pass. Commit: `feat: suggest adding the app to the home screen`.

### Task 6: Small leftovers from Plan 3

**Files:**
- Modify: `src/app/FindPart.tsx`, `src/app/SessionRun.tsx`, `src/app/SectionPractice.tsx`, `src/app/app.css`; `e2e/practice.spec.ts`, `e2e/today.spec.ts`

- [x] **Step 1: Failing browser tests.**
  - **Just play a song** leaves out a song with only a lesson, and says `None of your songs can be played along yet.` when that leaves none. **I forgot a part** still lists every song.
  - A section rated before midnight, with the session finished after it, is listed under "You practiced".
  - A section whose chords loop by tempo says `Timing is estimated.`; one with a tab or recording doesn't.
  - The notes heading on a song page is at least 48 px high.
- [x] **Step 2:** Run them. Expected: fail.
- [x] **Step 3: Implement.** The song list uses `canPlayAlong`. "You practiced" counts anything practiced on or after the session's day.
- [x] **Step 4:** Run every check. Expected: pass. Commit: `fix: small leftovers from the practice app`.

### Task 7: The project's front page

**Files:**
- Modify: `README.md`, `index.html`, the spec's "Demo for visitors"
- Create: `docs/images/today.png`, `docs/images/practice.png`

- [x] **Step 1:** Take both screenshots at 1180 × 820 with only the demo loaded. Look at each and make sure no other song, name or browser detail shows.
- [x] **Step 2:** The README opens with what it is, a link to <https://pick-up-my-guitar.vercel.app> with "choose **Try the demo**", and the screenshots. Then: how it is built, in one short paragraph (practice rules as plain tested modules, four players behind one interface, everything in the browser), and links to the design and plans. Update the status. Say that the demo song is original and lives in `src/demo/`, in place of the line about `public/demo/`.
- [x] **Step 3:** Add a one-sentence `<meta name="description">` to `index.html`. In the spec, record that the blues ships alone, and why.
- [x] **Step 4:** Run every check and commit: `docs: show the demo on the front page`.

### Task 8: Review, preview and merge

- [x] **Step 1:** Final whole-branch review by a fresh reviewer, then one fix pass.
- [ ] **Step 2: Stop.** Give the owner the preview link and these checks: the demo sounds right to a guitarist; its words are fine to publish; in Safari the home screen steps match what the iPad shows; a song added in Safari really is missing from the home screen app.
- [ ] **Step 3:** Fix what they find, then ask to merge. Watch the checks and the live site, try the demo there in a fresh browser, and ask the owner to confirm their own songs are still there.

### Task 9: The first week

**Files:**
- Create: `docs/first-week.md`

Doesn't wait for Tasks 1 to 8. The owner does this part.

- [x] **Step 1:** Write `docs/first-week.md` with two tables. Songs: La Bamba, Dammit and Banana Pancakes (played before: Yes); Knights of Cydonia and Gold on the Ceiling (No); each with what its pack has, time taken to make, and whether it is on the iPad. Days 1 to 7: practiced or not, minutes, playing within 30 seconds or not, and what got in the way. Add short steps for making a pack, and say that chords-only or lesson-only packs count.
- [ ] **Step 2: Stop.** The owner makes the packs still missing and adds them to the home screen app. Any song made with the old test page is made again.
- [ ] **Step 3:** The owner practices for seven days and says what happened each day, song names only. Fix anything that stops practice at once, on its own branch, asking before each merge. Collect the rest.
- [ ] **Step 4:** After day 7, back up from the iPad. Record the results. Version 1 is done when all five packs exist, at least five of the seven days had practice, and nothing that stops practice is open. Go through what was collected with the owner and choose what comes next from the spec's "Later versions".
