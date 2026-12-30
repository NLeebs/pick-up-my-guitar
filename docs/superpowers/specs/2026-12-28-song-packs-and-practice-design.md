# Pick Up My Guitar: song packs and practice (version 1)

Status: approved 2026-12-28.

Items marked **(decided)** were chosen by the owner. Items marked **(proposal)** are the designer's call and open to correction.

## Why this exists

The owner plays a real guitar through a small modeling amp (Spark Mini), with an iPad alongside. What keeps them from
playing is setup: finding the tab again, remembering the tuning and amp sound, and not knowing where to start. When a
chord or part of a solo is forgotten, they muddle through or go searching, and the session ends.

**Success:** open the iPad and be playing the right thing within about 30 seconds.

**Failure, even if everything works:** an empty app that demands typing and tagging before it is useful, or a session
spent operating software instead of playing.

## Goals

1. Say what to practice now, and open it ready to play.
2. Find any forgotten chord or section of a known song in two taps.
3. Keep tuning, amp settings, chords, lyrics, tabs and recording together, offline.
4. Slow down and loop any section, with a metronome.
5. Play a whole song along with the recording, showing lyrics, chords and the current section.
6. Move song setup away from practice time.
7. Cost nothing to run. Buying an occasional tab or recording is the owner's choice.
8. Serve as a public portfolio piece that a visitor can try without an account.

## Not in version 1

- Login and sync, a lick library and blues path, and listening to the guitar. See "Later versions".
- Controlling the amp. The app shows which preset to use; the player selects it.
- Finding or downloading songs, tabs or lyrics. No scraping.
- AI-written tabs or chords. The owner supplies the notes.
- An App Store app, Android phone layouts, or multiple users.

## Approaches considered

| Approach | Strength | Weakness |
|---|---|---|
| Saved links | Fastest to build | Links die; no tab player or looping of the real song |
| Import on the iPad | Full player, self-contained | All the setup lands on the iPad, next to the guitar |
| **Song packs (decided)** | Setup happens once, on a computer; practice is offline | A second tool to build |

Platform: an installable web app rather than a native one. Free Apple signing expires every seven days, the tab library
is web-first, and a visitor can open a link. The cost is weaker background audio and no Bluetooth amp control on iPad.

## The two parts

One codebase and one deployed site, with two areas:

- **Practice app**, designed for an iPad in landscape and usable in portrait.
- **Pack maker**, designed for a computer browser.

Everything runs in the browser. No file is ever uploaded to a server.

## Song packs

A pack is one `.zip` file per song. The owner moves it to the iPad through any file service (iCloud Drive, for example)
and opens it with **Add song**, which uses the iPad's file picker.

| File | Required | Contents |
|---|---|---|
| `song.json` | yes | Everything below, with a `schemaVersion` and a stable song id |
| `tab.*` | no | A tab file alphaTab can read, such as Guitar Pro or MusicXML |
| `recording.*` | no | An MP3 or M4A of the song, supplied by the owner |

`song.json` holds:

- Title, artist, key, tempo, capo and tuning (six string notes, plus a name such as "Drop D").
- Amp: hardware slot (1 to 4), preset name and free-text settings. All optional.
- Lyrics with chords, stored as ChordPro text, and any custom chord shapes.
- **Sections**: the things to practice, each defined once. Each has a stable id, name, kind (chords, riff, solo),
  difficulty (1 to 5), notes, and an optional YouTube lesson link with start and end times.
- **Play order**: every time a section occurs in the song, in order. Each occurrence points to its section and holds its
  own bar range, recording start and end, lyrics and chords, and length in bars. So a chorus is practiced once but
  appears wherever it is played, and two verses can share a section with different words. Practice uses the first
  occurrence unless the pack names another. History belongs to the section.
- Sync points linking tab bars to recording times.
- The learning order of sections.

**Minimum useful pack:** a title, a tuning, and one section with either chords or a lesson link. A song must be usable
in this state, and gain a tab later.

**On first import** the app asks one question: **Have you played this before?** Yes marks every section rusty; No marks
them new. Single sections can be changed on the song page. The first song imported becomes the focus song.

**Editing on the iPad** is limited to amp slot and settings, notes, and section state. The Spark Mini has only four
slots, so assignments will change. These edits are stored apart from the pack, survive replacing it, and are included
in backups. Everything else is changed in the pack maker.

Importing a pack whose song id already exists replaces its content and keeps practice history for sections whose ids
still exist. The app asks before replacing. A damaged pack, or one from a newer schema version, is refused with a plain
explanation and changes nothing.

## Pack maker

Target: a chords-only song in about 5 minutes, and a song with a tab and recording in about 15.

1. **Add what you have:** drop in a tab file, a recording, pasted chords over lyrics, or a lesson link.
2. **Check the draft.** The tool fills in what the material contains:
   - from a tab: title, artist, tuning, capo, tempo, section markers; the owner picks the guitar track
   - from pasted text: chords, lyrics, and headings such as `[Chorus]`
   - learning order: by difficulty, easiest first, estimated from tempo and note density
3. **Check the timing (chords-only songs):** each line of lyrics is assumed to last two bars, shown as an editable
   number per section. Tempo can be typed or tapped. Both can be skipped.
4. **Mark the recording:** play it and tap a key at the start of each section. With a tab present, tap the first beat of
   a few bars; the bars between are spaced evenly.
5. **Add the sound:** amp slot and settings.
6. **Export** the pack. An existing pack can be reopened and edited.

Drafting uses ordinary rules, not AI, so it is free and works offline. Anything not found is shown as a blank to fill,
never guessed; the two-bar line length is the one assumption, and it is labeled as such.

## Practice app

### Today (home)

```
 TODAY · 20 min                        [ Start ]
 ------------------------------------------------
 Song A · Solo, part 2       last: 70% speed
 Tune: Eb standard     Amp: slot 3, "Crunch"
 ------------------------------------------------
 Next:  Song B · chorus chords (rusty)
 Then:  Song C · play it through
 ------------------------------------------------
 [ I forgot a part ]   [ Just play a song ]
```

**Start** opens the first item, looped, at its next working speed. When an item needs a different tuning, the app says
so first and shows each string's note, with a reference tone.

### Building the queue (proposal)

One song at a time is the **focus song**, chosen by the owner. A session has a length (10, 20 or 30 minutes; 20 by
default) and items of about 5 minutes, chosen in this order:

1. One rusty or due section from any song, as a warm-up.
2. The focus song's next section in learning order.
3. The section with the lowest working speed among those being learned.
4. A play-through of a song whose sections are mostly solid. Every session ends with this when one is available.

Empty steps are filled from step 2, then step 1. Items sharing a tuning are kept together. Any item can be skipped
without penalty.

### Section practice

- Shows the tab when there is one, otherwise chords and lyrics, otherwise the lesson video. Other views are one tap away.
- Big controls: play and pause, speed, loop on or off, metronome, count-in, and tab sound or recording.
- After each round of about four loops: **Clean / Nearly / Not yet**.

What the section contains decides how it is practiced (proposal):

| Section has | What loops | Speed |
|---|---|---|
| Tab or recording | The bars or the recording | Percentage of full tempo |
| Chords and a tempo | The chords, with a metronome and highlighted changes | Percentage of full tempo |
| Chords, no tempo | Nothing; chords stay on screen | None; self-rating only |
| Lesson link only | The lesson, between its start and end | The nearest speed YouTube offers; self-rating only |

Sections with self-rating only become solid when rated Clean on two different days.

Speed rules (proposal), as a percentage of full tempo:

- New sections start at 60%; rusty ones start at 70%, or at their current speed if that is lower.
- Clean raises the speed by 5 points. Nearly keeps it. Two "Not yet" answers in a row lower it by 10, to no less than 40%.
- The owner can always set the speed by hand.
- Clean at 100% on two different days makes a section **solid**.
- Solid sections come back after 3, 7, 14, then 30 days. A review that isn't Clean marks the section **rusty**, at 70% or the speed
  it was played at if that is lower.

States: new, learning, solid, rusty.

### I forgot a part

Tap the song, then the section or chord. It opens at once, with chord diagrams and the looped tab. It does not affect the
queue unless the owner taps **Practice this**, which marks the section rusty.

### Play-along

- For playing live with the song: large lyrics and chords, the current section, and what comes next.
- Follows the recording when there is one. Otherwise it scrolls by tempo and line length, which is approximate, and a
  tap jumps to any line. With no tempo, the owner scrolls by hand.
- Few controls: play and pause, back one section, speed. The screen stays awake.
- Afterwards, one optional question: which sections were rough? Those become rusty.

### Library and song page

A searchable list with tuning and state, and a page per song showing sections, chords, tuning and amp settings.

## Playing real recordings

- **(decided)** The owner buys recordings, or uses files they already have, as unprotected MP3 or M4A. Tracks from a
  streaming subscription are locked to their own apps and won't work. The app never downloads or extracts audio.
- YouTube lessons play in YouTube's own visible player. Their audio is never separated or played in the background.
  Lessons need a connection; the rest of the app does not.

## Data and safety

- Packs and practice history live in the browser's storage on the iPad. The app asks for persistent storage and
  encourages adding it to the home screen, which exempts it from Safari's seven-day cleanup.
- The browser can still lose data, so **Back up** exports practice history and iPad edits to one file and **Restore** reads it. The
  app suggests a backup every two weeks. Packs are already files the owner holds.
- **The public repo and site contain code and demo content only.** Copyrighted lyrics, tabs, recordings and packs are
  never committed. Pack, tab and audio file types are git-ignored outside the demo folder, and an automated check
  fails if one appears elsewhere.

## Demo for visitors

A **Try the demo** button loads La Bamba and an original 12-bar blues. The La Bamba pack is an original, simple
arrangement of the traditional song, not Ritchie Valens's version, with no third-party recording. Its copyright status
must be confirmed before publishing; if it can't be, the blues ships alone.

**Decided 2026-12-30:** the blues, "Kitchen Light Blues", ships alone. The song La Bamba was described in print in 1844, but
no dated early printing of the tune and words sung today was found, so its status couldn't be confirmed. The blues, its
words and its tab were written for this app and live in `src/demo/`.

## Technology (stack agreed; details proposed)

- React and TypeScript, built with Vite and installable for offline use.
- alphaTab (MPL-2.0) for tabs. Its small logo must stay visible.
- IndexedDB for storage. Vercel (free Hobby plan) for hosting and deployment. GitHub Actions for tests. All free.
- Chord diagrams and the ChordPro view are our own components.
- Practice rules (queue, speed, review dates) and pack reading are plain modules, separate from the screens.

## Prove this first

The owner supplies one bought recording and a matching tab. Before building screens, a throwaway test on their iPad
must answer:

1. Does a recording slow down through alphaTab with its pitch unchanged?
2. Is the gap when a recording loops acceptable?
3. Do a tab and recording stay in step at 60% speed?
4. Do imported packs survive closing the app and going offline?

If 1 or 3 fails, use the browser's own audio player for recordings, with our own section markers. If 2 fails, loop the
tab sound and keep recordings for play-along. If 4 fails, stop and bring the owner a choice between re-importing packs
and wrapping the app as a native one.

## Testing

- Unit tests for practice rules, pack reading and writing, chord text and tab drafting.
- Browser tests for: open a pack, start today's session, find a forgotten part, back up and restore.
- A short manual checklist on the real iPad, for sound, screen wake and offline use.

## First real use

The owner makes these packs, which also tests the pack maker. Chords-only or lesson-only packs count. Version 1 is done
when all five exist and the owner has practiced from the app for a week:
La Bamba, Dammit, Banana Pancakes (rusty); Knights of Cydonia, Gold on the Ceiling (new). Only the demo version of La
Bamba is public.

## Later versions

1. **Licks and blues.** A lick is a small pack with one section, tagged by key, style and position, practiced over a
   backing track in several keys. The pack format should not block this.
2. **Login and sync** across devices, on a free tier.
3. **Listening:** a tuner first, then single-note checking. Full Guitar Hero-style scoring only if still wanted.

**Upkeep, as its own change:** move from Node 24 to 26 everywhere at once: `package.json`, the lock file, the GitHub checks,
the README, Vercel's project setting and the owner's computer. Nothing needs it yet.

## Left to the builder

Visual style (mockups go to the owner before screens are built), internal structure, exact schema, test tools and the
difficulty estimate.
